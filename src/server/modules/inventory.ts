// Inventory endpoints: stock per SKU, low-stock / out-of-stock views, manual adjustments with a reason, the
// stock movement history and SKU lookup (for barcode scanners). Stock history rows are written by the database
// trigger described in db/migrations/0004_inventory_shipping.sql; this module only tags each change.
import { likePattern } from "@/server/catalog/product-json";
import { db, tx, type Queryable } from "@/server/db";
import {
  ApiError,
  bodyObject,
  isUuid,
  pagination,
  parseFilter,
  parsePaging,
  str,
  type HandlerContext,
  type HandlerResult,
  type Route,
} from "@/server/http";
import { isManualStockReason, MANUAL_STOCK_REASONS, setStockContext, STOCK_REASON_LABELS, type StockReason } from "@/server/inventory/stock-context";
import { addDhakaDayRange } from "@/server/sales/filters";

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;
const MAX_ADJUST_ITEMS = 200;
const MAX_STOCK = 1_000_000;

export const STOCK_STATUSES = ["in_stock", "low_stock", "out_of_stock", "untracked"] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export type InventoryItemJson = {
  variantId: string;
  sku: string;
  productId: string;
  productName: string;
  productSlug: string;
  productActive: boolean;
  categoryId: number;
  categoryName: string | null;
  /** Option values, e.g. "Ruby" or "Ruby / 100g"; "" for a simple product. */
  variantName: string;
  image: string | null;
  price: number;
  salePrice: number;
  isInventory: boolean;
  quantity: number;
  /** The variant's own threshold, or null when it follows the store setting. */
  lowStockThreshold: number | null;
  effectiveThreshold: number;
  status: StockStatus;
  updatedAt: string;
};

export type StockMovementJson = {
  id: number;
  variantId: string | null;
  productId: string | null;
  productName: string | null;
  sku: string;
  change: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  reasonLabel: string;
  reference: string | null;
  note: string | null;
  admin: { id: string; email: string } | null;
  createdAt: string;
};

/** The store-wide threshold (settings row, or the default before settings were first saved). */
export async function storeLowStockThreshold(q: Queryable = db): Promise<number> {
  const row = await q.query<{ t: number }>("SELECT low_stock_threshold AS t FROM settings WHERE id = 1");
  return row[0]?.t ?? DEFAULT_LOW_STOCK_THRESHOLD;
}

/** FROM clause shared by every inventory read: variants with product, category and the effective threshold. */
const FROM = `
  FROM product_variants v
  JOIN products p ON p.id = v.product_id
  LEFT JOIN categories c ON c.id = p.category_id
  CROSS JOIN (SELECT COALESCE((SELECT low_stock_threshold FROM settings WHERE id = 1), ${DEFAULT_LOW_STOCK_THRESHOLD}) AS t) store`;

const THRESHOLD = "COALESCE(v.low_stock_threshold, store.t)";

const STATUS_SQL = `CASE WHEN NOT v.is_inventory THEN 'untracked'
  WHEN v.quantity = 0 THEN 'out_of_stock'
  WHEN v.quantity <= ${THRESHOLD} THEN 'low_stock'
  ELSE 'in_stock' END`;

const STATUS_WHERE: Record<string, string> = {
  in_stock: `v.is_inventory AND v.quantity > ${THRESHOLD}`,
  low_stock: `v.is_inventory AND v.quantity > 0 AND v.quantity <= ${THRESHOLD}`,
  out_of_stock: "v.is_inventory AND v.quantity = 0",
  untracked: "NOT v.is_inventory",
  attention: `v.is_inventory AND v.quantity <= ${THRESHOLD}`,
};

const ITEM_COLUMNS = `
  v.id AS "variantId", v.sku, p.id AS "productId", p.name AS "productName", p.slug AS "productSlug",
  p.is_active AS "productActive", p.category_id AS "categoryId", c.name AS "categoryName",
  COALESCE((SELECT string_agg(av.value, ' / ' ORDER BY a.created_at, a.name)
              FROM product_variant_attributes pva
              JOIN attributes a ON a.id = pva.attribute_id
              JOIN attribute_values av ON av.id = pva.attribute_value_id
             WHERE pva.variant_id = v.id), '') AS "variantName",
  COALESCE(v.image, p.thumbnail_image) AS image, v.price::float8 AS price, v.sale_price::float8 AS "salePrice",
  v.is_inventory AS "isInventory", v.quantity, v.low_stock_threshold AS "lowStockThreshold",
  ${THRESHOLD} AS "effectiveThreshold", ${STATUS_SQL} AS status, iso(v.updated_at) AS "updatedAt"`;

const SORTS: Record<string, string> = {
  quantity: "v.quantity ASC, lower(p.name), v.position",
  "-quantity": "v.quantity DESC, lower(p.name), v.position",
  sku: "lower(v.sku)",
  name: "lower(p.name), v.position",
  "-name": "lower(p.name) DESC, v.position",
  "-updatedAt": "v.updated_at DESC, lower(v.sku)",
};

async function loadItems(q: Queryable, where: string, params: unknown[]): Promise<InventoryItemJson[]> {
  return q.query<InventoryItemJson>(`SELECT ${ITEM_COLUMNS} ${FROM} WHERE ${where} ORDER BY lower(p.name), v.position`, params);
}

async function listInventory(ctx: HandlerContext): Promise<HandlerResult> {
  const { page, limit, offset } = parsePaging(ctx.query);
  const sortKey = ctx.query.sort ?? "name";
  if (!Object.hasOwn(SORTS, sortKey)) throw new ApiError("Invalid sort.", 400);
  const filter = parseFilter(ctx.query);

  const where: string[] = [];
  const params: unknown[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const status = filter.status ?? ctx.query.status;
  if (status !== undefined && status !== null && status !== "" && status !== "all") {
    if (typeof status !== "string" || !Object.hasOwn(STATUS_WHERE, status)) {
      throw new ApiError(`Unknown stock status. Use one of: ${[...STOCK_STATUSES, "attention"].join(", ")}.`, 400);
    }
    where.push(STATUS_WHERE[status]);
  }
  const categoryId = filter.categoryId ?? ctx.query.categoryId;
  if (categoryId !== undefined && categoryId !== null && categoryId !== "") {
    if (!/^\d{1,9}$/.test(String(categoryId))) throw new ApiError("Invalid category.", 400);
    where.push(`p.category_id = ${bind(Number(categoryId))}`);
  }
  const active = filter.isActive;
  if (typeof active === "boolean") where.push(`p.is_active = ${bind(active)}`);

  const term = (ctx.query.search ?? "").trim().slice(0, 100);
  if (term) {
    const pattern = bind(likePattern(term));
    where.push(`(v.sku ILIKE ${pattern} ESCAPE '\\' OR p.name ILIKE ${pattern} ESCAPE '\\')`);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const filterParams = [...params]; // before LIMIT/OFFSET are bound below
  const [count, rows] = await Promise.all([
    db.query<{ n: number }>(`SELECT count(*)::int AS n ${FROM} ${whereSql}`, filterParams),
    db.query<InventoryItemJson>(
      `SELECT ${ITEM_COLUMNS} ${FROM} ${whereSql} ORDER BY ${SORTS[sortKey]} LIMIT ${bind(limit)} OFFSET ${bind(offset)}`,
      params
    ),
  ]);
  return { data: rows, pagination: pagination(count[0].n, page, limit) };
}

async function inventorySummary(): Promise<HandlerResult> {
  const row = await db.one<Record<string, number>>(
    `SELECT count(*)::int AS "totalSkus",
            count(*) FILTER (WHERE v.is_inventory)::int AS "trackedSkus",
            count(*) FILTER (WHERE ${STATUS_WHERE.out_of_stock})::int AS "outOfStock",
            count(*) FILTER (WHERE ${STATUS_WHERE.low_stock})::int AS "lowStock",
            COALESCE(sum(v.quantity) FILTER (WHERE v.is_inventory), 0)::int AS "totalUnits",
            COALESCE(sum(v.quantity * v.sale_price) FILTER (WHERE v.is_inventory), 0)::float8 AS "stockValue",
            COALESCE(sum(v.quantity * v.price) FILTER (WHERE v.is_inventory), 0)::float8 AS "retailValue",
            min(store.t)::int AS "lowStockThreshold"
       ${FROM}`
  );
  return {
    data: row ?? { totalSkus: 0, trackedSkus: 0, outOfStock: 0, lowStock: 0, totalUnits: 0, stockValue: 0, retailValue: 0, lowStockThreshold: await storeLowStockThreshold() },
  };
}

/* ------------------------------------------------------------------ */
/* Adjustments                                                          */
/* ------------------------------------------------------------------ */

type AdjustMode = "add" | "remove" | "set";
type AdjustLine = { key: string; byId: boolean; mode: AdjustMode; quantity: number };

function parseAdjust(raw: unknown): { lines: AdjustLine[]; reason: StockReason; note: string | null; reference: string | null } {
  const body = bodyObject(raw);
  const reason = body.reason ?? "adjustment";
  if (!isManualStockReason(reason)) throw new ApiError(`Reason must be one of: ${MANUAL_STOCK_REASONS.join(", ")}.`, 400);
  const note = str(body, "note", { max: 500 }) || null;
  const reference = str(body, "reference", { max: 100 }) || null;

  const items = body.items;
  if (!Array.isArray(items) || items.length === 0) throw new ApiError("Add at least one item to adjust.", 400);
  if (items.length > MAX_ADJUST_ITEMS) throw new ApiError(`You can adjust at most ${MAX_ADJUST_ITEMS} items at a time.`, 400);
  const seen = new Set<string>();
  const lines = items.map((item, i): AdjustLine => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new ApiError(`Item ${i + 1} is invalid.`, 400);
    const o = item as Record<string, unknown>;
    let key: string;
    let byId: boolean;
    if (o.variantId !== undefined && o.variantId !== null) {
      if (!isUuid(o.variantId)) throw new ApiError(`Item ${i + 1}: variantId must be a UUID.`, 400);
      key = o.variantId.toLowerCase();
      byId = true;
    } else {
      const sku = str(o, "sku", { required: true, max: 32, label: `item ${i + 1} SKU` })!;
      key = sku.toLowerCase();
      byId = false;
    }
    const mode = o.mode ?? "add";
    if (mode !== "add" && mode !== "remove" && mode !== "set") throw new ApiError(`Item ${i + 1}: mode must be add, remove or set.`, 400);
    const quantity = o.quantity;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_STOCK) {
      throw new ApiError(`Item ${i + 1}: quantity must be a whole number from 0 to ${MAX_STOCK}.`, 400);
    }
    if (mode !== "set" && quantity === 0) throw new ApiError(`Item ${i + 1}: quantity must be at least 1.`, 400);
    const dedupe = `${byId ? "id" : "sku"}:${key}`;
    if (seen.has(dedupe)) throw new ApiError(`Item ${i + 1} repeats an item already in the list.`, 400);
    seen.add(dedupe);
    return { key, byId, mode, quantity };
  });
  return { lines, reason, note, reference };
}

async function adjustStock(ctx: HandlerContext): Promise<HandlerResult> {
  const { lines, reason, note, reference } = parseAdjust(ctx.body);
  const ids = lines.filter((l) => l.byId).map((l) => l.key);
  const skus = lines.filter((l) => !l.byId).map((l) => l.key);

  const items = await tx(async (q) => {
    // Lock order shared with checkout and product edits: products first, then variants, each by id.
    const found = await q.query<{ id: string; product_id: string; sku: string; quantity: number; is_inventory: boolean }>(
      `SELECT id, product_id, sku, quantity, is_inventory FROM product_variants
        WHERE id = ANY($1::uuid[]) OR lower(sku) = ANY($2::text[])`,
      [ids, skus]
    );
    const productIds = [...new Set(found.map((v) => v.product_id))].sort();
    if (productIds.length) await q.query("SELECT id FROM products WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE", [productIds]);
    const locked = await q.query<{ id: string; sku: string; quantity: number; is_inventory: boolean }>(
      "SELECT id, sku, quantity, is_inventory FROM product_variants WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE",
      [found.map((v) => v.id)]
    );
    const byId = new Map(locked.map((v) => [v.id, v]));
    const bySku = new Map(locked.map((v) => [v.sku.toLowerCase(), v]));

    const updates = new Map<string, number>();
    for (const line of lines) {
      const v = line.byId ? byId.get(line.key) : bySku.get(line.key);
      if (!v) throw new ApiError(line.byId ? "A variant in the list no longer exists." : `No product has SKU "${line.key.toUpperCase()}".`, 404);
      if (!v.is_inventory) throw new ApiError(`SKU ${v.sku} does not track stock (made to order). Turn on stock tracking in the product first.`, 400);
      if (updates.has(v.id)) throw new ApiError(`SKU ${v.sku} appears twice in the list.`, 400);
      const next = line.mode === "set" ? line.quantity : line.mode === "add" ? v.quantity + line.quantity : v.quantity - line.quantity;
      if (next < 0) throw new ApiError(`SKU ${v.sku} has only ${v.quantity} in stock; you cannot remove ${line.quantity}.`, 400);
      if (next > MAX_STOCK) throw new ApiError(`SKU ${v.sku} would exceed ${MAX_STOCK} units.`, 400);
      updates.set(v.id, next);
    }

    await setStockContext(q, { reason, reference, note, adminId: ctx.admin?.id });
    await q.query(
      `UPDATE product_variants pv SET quantity = u.qty, updated_at = now()
         FROM unnest($1::uuid[], $2::int[]) AS u(id, qty) WHERE pv.id = u.id AND pv.quantity <> u.qty`,
      [[...updates.keys()], [...updates.values()]]
    );
    return loadItems(q, "v.id = ANY($1::uuid[])", [[...updates.keys()]]);
  });
  return { data: items, message: items.length === 1 ? "Stock updated." : `Stock updated for ${items.length} items.` };
}

async function updateThreshold(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.params.variantId;
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  const body = bodyObject(ctx.body);
  if (!("lowStockThreshold" in body)) throw new ApiError("Send lowStockThreshold (a whole number, or null to follow the store setting).", 400);
  const value = body.lowStockThreshold;
  if (value !== null && (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100_000)) {
    throw new ApiError("Low-stock threshold must be a whole number from 0 to 100000, or null.", 400);
  }
  const updated = await db.query("UPDATE product_variants SET low_stock_threshold = $2, updated_at = now() WHERE id = $1 RETURNING id", [id, value]);
  if (updated.length === 0) throw new ApiError("Not found.", 404);
  return { data: (await loadItems(db, "v.id = $1", [id]))[0], message: "Low-stock threshold saved." };
}

/* ------------------------------------------------------------------ */
/* Movements                                                            */
/* ------------------------------------------------------------------ */

async function listMovements(ctx: HandlerContext): Promise<HandlerResult> {
  const { page, limit, offset } = parsePaging(ctx.query);
  const where: string[] = [];
  const params: unknown[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (ctx.query.variantId) {
    if (!isUuid(ctx.query.variantId)) throw new ApiError("Invalid variantId.", 400);
    where.push(`m.variant_id = ${bind(ctx.query.variantId)}`);
  }
  if (ctx.query.sku) where.push(`lower(m.sku) = lower(${bind(ctx.query.sku.trim().slice(0, 32))})`);
  if (ctx.query.reason) {
    if (!Object.hasOwn(STOCK_REASON_LABELS, ctx.query.reason)) throw new ApiError("Unknown reason.", 400);
    where.push(`m.reason = ${bind(ctx.query.reason)}`);
  }
  if (ctx.query.direction === "in") where.push("m.change > 0");
  else if (ctx.query.direction === "out") where.push("m.change < 0");
  const term = (ctx.query.search ?? "").trim().slice(0, 100);
  if (term) {
    const pattern = bind(likePattern(term));
    where.push(`(m.sku ILIKE ${pattern} ESCAPE '\\' OR p.name ILIKE ${pattern} ESCAPE '\\' OR m.reference ILIKE ${pattern} ESCAPE '\\')`);
  }
  addDhakaDayRange(ctx.query, "m.created_at", where, params);

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const fromSql = "FROM stock_movements m LEFT JOIN products p ON p.id = m.product_id LEFT JOIN admins ad ON ad.id = m.admin_id";
  const filterParams = [...params]; // before LIMIT/OFFSET are bound below
  const [count, rows] = await Promise.all([
    db.query<{ n: number }>(`SELECT count(*)::int AS n ${fromSql} ${whereSql}`, filterParams),
    db.query<Omit<StockMovementJson, "reasonLabel" | "admin"> & { adminId: string | null; adminEmail: string | null }>(
      `SELECT m.id::int AS id, m.variant_id AS "variantId", m.product_id AS "productId", p.name AS "productName", m.sku,
              m.change, m.quantity_before AS "quantityBefore", m.quantity_after AS "quantityAfter", m.reason, m.reference, m.note,
              ad.id AS "adminId", ad.email AS "adminEmail", iso(m.created_at) AS "createdAt"
         ${fromSql} ${whereSql}
        ORDER BY m.created_at DESC, m.id DESC LIMIT ${bind(limit)} OFFSET ${bind(offset)}`,
      params
    ),
  ]);
  const data: StockMovementJson[] = rows.map(({ adminId, adminEmail, ...m }) => ({
    ...m,
    reasonLabel: STOCK_REASON_LABELS[m.reason as StockReason] ?? m.reason,
    admin: adminId ? { id: adminId, email: adminEmail ?? "" } : null,
  }));
  return { data, pagination: pagination(count[0].n, page, limit) };
}

export const routes: Route[] = [
  { method: "GET", pattern: "/admin-app/inventory", auth: "admin", handler: listInventory },
  { method: "GET", pattern: "/admin-app/inventory/summary", auth: "admin", handler: inventorySummary },
  {
    method: "GET",
    pattern: "/admin-app/inventory/reasons",
    auth: "admin",
    async handler() {
      return {
        data: Object.entries(STOCK_REASON_LABELS).map(([value, label]) => ({
          value,
          label,
          manual: (MANUAL_STOCK_REASONS as readonly string[]).includes(value),
        })),
      };
    },
  },
  { method: "GET", pattern: "/admin-app/inventory/movements", auth: "admin", handler: listMovements },
  {
    method: "GET",
    pattern: "/admin-app/inventory/sku/:sku",
    auth: "admin",
    async handler(ctx) {
      const item = (await loadItems(db, "lower(v.sku) = lower($1)", [ctx.params.sku.trim().slice(0, 64)]))[0];
      if (!item) throw new ApiError(`No product has SKU "${ctx.params.sku}".`, 404);
      return { data: item };
    },
  },
  { method: "POST", pattern: "/admin-app/inventory/adjust", auth: "admin", handler: adjustStock },
  { method: "PATCH", pattern: "/admin-app/inventory/:variantId", auth: "admin", handler: updateThreshold },
];
