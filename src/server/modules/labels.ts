// Barcode labels: the saved label design (template) and the data to print labels for chosen SKUs, including a
// ready-made Code 128 SVG per SKU, so the admin designer and a mobile app print the same thing.
import { BRAND } from "@/lib/brand";
import { canEncodeCode128, code128Svg } from "@/lib/barcode/code128";
import { DEFAULT_LABEL_TEMPLATE, LABEL_PRESETS, normalizeLabelTemplate } from "@/lib/labels";
import { db } from "@/server/db";
import { ApiError, bodyObject, isUuid, type Route } from "@/server/http";

const MAX_COPIES = 500;
const MAX_LABELS = 3000;
const MAX_ITEMS = 300;

export type LabelDataJson = {
  variantId: string;
  productId: string;
  sku: string;
  productName: string;
  variantName: string;
  price: number;
  salePrice: number;
  quantity: number;
  isInventory: boolean;
  copies: number;
  /** Code 128 of the SKU (no text under the bars; print the SKU separately). */
  barcodeSvg: string | null;
};

async function loadTemplate() {
  const row = await db.one<{ label_template: unknown }>("SELECT label_template FROM settings WHERE id = 1");
  return row?.label_template ? normalizeLabelTemplate(row.label_template).template : DEFAULT_LABEL_TEMPLATE;
}

type VariantRow = Omit<LabelDataJson, "copies" | "barcodeSvg">;

const VARIANT_SELECT = `
  SELECT v.id AS "variantId", p.id AS "productId", v.sku, p.name AS "productName",
         COALESCE((SELECT string_agg(av.value, ' / ' ORDER BY a.created_at, a.name)
                     FROM product_variant_attributes pva
                     JOIN attributes a ON a.id = pva.attribute_id
                     JOIN attribute_values av ON av.id = pva.attribute_value_id
                    WHERE pva.variant_id = v.id), '') AS "variantName",
         v.price::float8 AS price, v.sale_price::float8 AS "salePrice", v.quantity, v.is_inventory AS "isInventory"
    FROM product_variants v JOIN products p ON p.id = v.product_id`;

function copiesOf(raw: unknown, fallback: number, label: string): number {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0 || raw > MAX_COPIES) {
    throw new ApiError(`${label}: copies must be a whole number from 0 to ${MAX_COPIES}.`, 400);
  }
  return raw;
}

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/admin-app/labels/template",
    auth: "admin",
    async handler() {
      return { data: { template: await loadTemplate(), defaults: DEFAULT_LABEL_TEMPLATE, presets: LABEL_PRESETS, storeName: BRAND.name } };
    },
  },
  {
    method: "PUT",
    pattern: "/admin-app/labels/template",
    auth: "admin",
    async handler(ctx) {
      const { template, errors } = normalizeLabelTemplate(bodyObject(ctx.body), true);
      if (errors.length) throw new ApiError(errors[0], 400);
      await db.query(
        `INSERT INTO settings (id, label_template) VALUES (1, $1::jsonb)
         ON CONFLICT (id) DO UPDATE SET label_template = EXCLUDED.label_template, updated_at = now()`,
        [JSON.stringify(template)]
      );
      return { data: template, message: "Label design saved." };
    },
  },
  {
    // Body: { items: [{ sku | variantId, copies? }] } and/or { productIds: [...] }. Copies default to 1;
    // `copiesFromStock: true` prints one label per unit in stock instead (handy after a restock).
    method: "POST",
    pattern: "/admin-app/labels/data",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      const fromStock = body.copiesFromStock === true;
      const items = body.items === undefined ? [] : body.items;
      const productIds = body.productIds === undefined ? [] : body.productIds;
      if (!Array.isArray(items) || !Array.isArray(productIds)) throw new ApiError("items and productIds must be lists.", 400);
      if (items.length + productIds.length === 0) throw new ApiError("Choose at least one product or SKU.", 400);
      if (items.length > MAX_ITEMS || productIds.length > MAX_ITEMS) throw new ApiError(`At most ${MAX_ITEMS} entries at a time.`, 400);
      if (!productIds.every(isUuid)) throw new ApiError("productIds must be product UUIDs.", 400);

      const wanted: { key: string; byId: boolean; copies: number | null }[] = items.map((item, i) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) throw new ApiError(`Item ${i + 1} is invalid.`, 400);
        const o = item as Record<string, unknown>;
        const copies = o.copies === undefined ? null : copiesOf(o.copies, 1, `Item ${i + 1}`);
        if (o.variantId !== undefined) {
          if (!isUuid(o.variantId)) throw new ApiError(`Item ${i + 1}: variantId must be a UUID.`, 400);
          return { key: o.variantId.toLowerCase(), byId: true, copies };
        }
        if (typeof o.sku !== "string" || !o.sku.trim()) throw new ApiError(`Item ${i + 1}: give a sku or variantId.`, 400);
        return { key: o.sku.trim().toLowerCase(), byId: false, copies };
      });

      const rows = await db.query<VariantRow>(
        `${VARIANT_SELECT}
          WHERE v.id = ANY($1::uuid[]) OR lower(v.sku) = ANY($2::text[]) OR v.product_id = ANY($3::uuid[])
          ORDER BY lower(p.name), v.position`,
        [wanted.filter((w) => w.byId).map((w) => w.key), wanted.filter((w) => !w.byId).map((w) => w.key), productIds]
      );
      const missing = wanted.filter((w) => !rows.some((r) => (w.byId ? r.variantId === w.key : r.sku.toLowerCase() === w.key)));
      if (missing.length) throw new ApiError(`Not found: ${missing.map((m) => (m.byId ? "a variant" : m.key.toUpperCase())).join(", ")}.`, 404);

      const svgCache = new Map<string, string | null>();
      let total = 0;
      const data: LabelDataJson[] = rows.map((r) => {
        const explicit = wanted.find((w) => (w.byId ? r.variantId === w.key : r.sku.toLowerCase() === w.key));
        const stockCopies = r.isInventory ? Math.min(MAX_COPIES, r.quantity) : 1;
        const copies = explicit?.copies ?? (fromStock ? stockCopies : 1);
        total += copies;
        if (!svgCache.has(r.sku)) svgCache.set(r.sku, canEncodeCode128(r.sku) ? code128Svg(r.sku, { showText: false, quietZone: 10, height: 50 }) : null);
        return { ...r, copies, barcodeSvg: svgCache.get(r.sku) ?? null };
      });
      if (total > MAX_LABELS) throw new ApiError(`That is ${total} labels; print at most ${MAX_LABELS} at a time.`, 400);
      return { data, message: `${total} ${total === 1 ? "label" : "labels"}.` };
    },
  },
];
