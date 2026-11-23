// Order endpoints: checkout (public) and the admin list / summary / detail / status updates.
// Money is computed here from database prices; stock and `sold_count` change inside the same transaction.
import { BRAND } from "@/lib/brand";
import { DELIVERY_AREAS, deliveryCharge, type DeliveryArea } from "@/lib/delivery";
import { db, tx, type Queryable } from "@/server/db";
import {
  ApiError,
  bodyObject,
  isUuid,
  pagination,
  parseFilter,
  parsePaging,
  pgErrorCode,
  str,
  type HandlerContext,
  type HandlerResult,
  type Route,
} from "@/server/http";
import { setStockContext } from "@/server/inventory/stock-context";
import { addDhakaDayRange, escapeLike } from "@/server/sales/filters";
import { ORDER_COLUMNS, attachLines, loadOrder, type OrderJson } from "@/server/sales/order-json";
import {
  ORDER_STATUSES,
  emptyStatusCounts,
  isOrderStatus,
  isPaymentStatus,
  isVoidStatus,
  type OrderStatusValue,
} from "@/server/sales/status";

const UNAVAILABLE = "Some items in your cart are no longer available. Please review your cart.";
const PHONE_RE = /^01[3-9]\d{8}$/;
const MAX_LINES = 50;
const MAX_QUANTITY = 99;
const NOTE_MARKER = "\nNote: ";

/** `sort` query values -> ORDER BY (whitelist; never interpolate the raw value). */
const SORTS: Record<string, string> = {
  "-createdAt": "o.created_at DESC, o.serial_id DESC",
  createdAt: "o.created_at ASC, o.serial_id ASC",
  "-totalAmount": "o.total_amount DESC, o.created_at DESC, o.serial_id DESC",
  totalAmount: "o.total_amount ASC, o.created_at DESC, o.serial_id DESC",
};

/**
 * Runs `fn` again when Postgres aborted it as a deadlock victim (40P01) or a serialization failure (40001).
 * Our own transactions lock in one fixed order, so this only matters when another writer (e.g. a product
 * edit) took the same rows in the opposite order.
 */
async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const code = pgErrorCode(err);
      if (attempt >= attempts || (code !== "40P01" && code !== "40001")) throw err;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Checkout                                                             */
/* ------------------------------------------------------------------ */

type CheckoutLine = { productId: string; variantId: string | null; quantity: number };

type Checkout = { name: string; phone: string; address: string; area: DeliveryArea; lines: CheckoutLine[] };

/** Validates the POST /public/orders body. Client prices and totals are deliberately ignored. */
function parseCheckout(raw: unknown): Checkout {
  const body = bodyObject(raw);

  const name = str(body, "orderName", { required: true, max: 100, label: "name" })!;
  const phone = str(body, "orderPhone", { required: true, label: "phone number" })!;
  if (!PHONE_RE.test(phone)) throw new ApiError("Enter a valid 11-digit mobile number, e.g. 01712345678.", 400);
  const address = str(body, "orderAddress", { required: true, max: 1100, label: "address" })!;

  const area = body.orderArea;
  if (!DELIVERY_AREAS.some((a) => a.value === area)) {
    throw new ApiError("Choose a delivery area: Inside Dhaka (INSIDE) or Outside Dhaka (OUTSIDE).", 400);
  }

  const method = body.paymentMethod;
  if (method !== undefined && method !== null && method !== "CASH") {
    throw new ApiError("Only cash on delivery (CASH) is available.", 400);
  }

  const shipping = body.shippingCharge;
  if (shipping !== undefined && shipping !== null && shipping !== deliveryCharge(area as DeliveryArea)) {
    throw new ApiError("Delivery charge does not match the delivery area.", 400);
  }

  const products = body.products;
  if (!Array.isArray(products) || products.length === 0) throw new ApiError("Your cart is empty.", 400);
  if (products.length > MAX_LINES) throw new ApiError(`You can order at most ${MAX_LINES} items at a time.`, 400);
  const lines = products.map((item): CheckoutLine => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new ApiError("Invalid items in your cart. Please review your cart.", 400);
    const line = item as Record<string, unknown>;
    if (!isUuid(line.productId)) throw new ApiError("Invalid items in your cart. Please review your cart.", 400);
    const variantId = line.productVariantId ?? null;
    if (variantId !== null && !isUuid(variantId)) throw new ApiError("Invalid items in your cart. Please review your cart.", 400);
    const quantity = line.quantity;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      throw new ApiError(`Quantity must be a whole number from 1 to ${MAX_QUANTITY}.`, 400);
    }
    return { productId: line.productId.toLowerCase(), variantId: variantId === null ? null : (variantId as string).toLowerCase(), quantity };
  });

  return { name, phone, address, area: area as DeliveryArea, lines };
}

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  is_attributes: boolean;
  is_active: boolean;
  thumbnail_image: string | null;
  gallery_images: string[] | null;
};

type VariantRow = {
  id: string;
  product_id: string;
  sku: string;
  price: string;
  sale_price: string;
  is_inventory: boolean;
  quantity: number;
  image: string | null;
};

const toCents = (numeric: string): number => Math.round(Number(numeric) * 100);
const fromCents = (cents: number): string => (cents / 100).toFixed(2);

/** The part of an order address before the delivery note ("<address>\nNote: <remarks>"). */
function addressWithoutNote(orderAddress: string): string {
  const i = orderAddress.indexOf(NOTE_MARKER);
  return (i === -1 ? orderAddress : orderAddress.slice(0, i)).trim();
}

const placeOrder = (checkout: Checkout): Promise<OrderJson> => withRetry(() => placeOrderOnce(checkout));

async function placeOrderOnce(checkout: Checkout): Promise<OrderJson> {
  const { lines } = checkout;

  return tx(async (q) => {
    /* 1. Lock what is being bought. Every transaction locks in the same order (products by id, then
          variants by id), so concurrent checkouts cannot deadlock and the stock check below is race-free. */
    const productIds = [...new Set(lines.map((l) => l.productId))].sort();
    const products = new Map(
      (
        await q.query<ProductRow>(
          `SELECT id, name, slug, is_attributes, is_active, thumbnail_image, gallery_images
             FROM products WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE`,
          [productIds]
        )
      ).map((p) => [p.id, p])
    );

    const explicitVariantIds = [...new Set(lines.flatMap((l) => (l.variantId ? [l.variantId] : [])))];
    const implicitProductIds = [...new Set(lines.filter((l) => !l.variantId).map((l) => l.productId))];
    const variantRows = await q.query<VariantRow>(
      `SELECT id, product_id, sku, price::text AS price, sale_price::text AS sale_price, is_inventory, quantity, image
         FROM product_variants WHERE id = ANY($1::uuid[]) OR product_id = ANY($2::uuid[]) ORDER BY id FOR UPDATE`,
      [explicitVariantIds, implicitProductIds]
    );
    const variants = new Map(variantRows.map((v) => [v.id, v]));
    const variantsByProduct = new Map<string, VariantRow[]>();
    for (const v of variantRows) variantsByProduct.set(v.product_id, [...(variantsByProduct.get(v.product_id) ?? []), v]);

    /* 2. Resolve every line to a (product, variant) pair. */
    const resolved = lines.map((line) => {
      const product = products.get(line.productId);
      if (!product || !product.is_active) throw new ApiError(UNAVAILABLE, 400);
      let variant: VariantRow | undefined;
      if (line.variantId) {
        variant = variants.get(line.variantId);
        if (!variant || variant.product_id !== product.id) throw new ApiError(UNAVAILABLE, 400);
      } else {
        const own = variantsByProduct.get(product.id) ?? [];
        if (product.is_attributes || own.length !== 1) throw new ApiError(UNAVAILABLE, 400);
        variant = own[0];
      }
      return { line, product, variant };
    });

    /* 3. Stock: quantities are summed per variant, so two lines of the same variant cannot oversell. */
    const wanted = new Map<string, number>();
    const soldOut: string[] = [];
    for (const { line, variant } of resolved) wanted.set(variant.id, (wanted.get(variant.id) ?? 0) + line.quantity);
    for (const { product, variant } of resolved) {
      if (variant.is_inventory && variant.quantity < (wanted.get(variant.id) ?? 0) && !soldOut.includes(product.name)) {
        soldOut.push(product.name);
      }
    }
    if (soldOut.length > 0) throw new ApiError(`Sorry, some items just sold out: ${soldOut.join(", ")}.`, 409);

    /* 4. Totals come from the database prices (a number of cents, so no floating point drift). */
    let subtotalCents = 0;
    for (const { line, variant } of resolved) subtotalCents += toCents(variant.sale_price) * line.quantity;
    const shippingCents = deliveryCharge(checkout.area) * 100;

    /* 5. Take the stock and count the sales. The invoice id is drawn first so the stock log can cite it. */
    const { serial } = (await q.query<{ serial: number }>("SELECT nextval('order_serial_seq')::int AS serial"))[0];
    const invoiceId = `${BRAND.invoicePrefix}${serial}`;
    await setStockContext(q, { reason: "sale", reference: invoiceId });
    const stockIds: string[] = [];
    const stockQty: number[] = [];
    for (const [variantId, qty] of wanted) {
      if (variants.get(variantId)?.is_inventory) {
        stockIds.push(variantId);
        stockQty.push(qty);
      }
    }
    if (stockIds.length > 0) {
      await q.query(
        `UPDATE product_variants pv SET quantity = pv.quantity - v.qty, updated_at = now()
           FROM unnest($1::uuid[], $2::int[]) AS v(id, qty) WHERE pv.id = v.id`,
        [stockIds, stockQty]
      );
    }
    const soldByProduct = new Map<string, number>();
    for (const { line, product } of resolved) soldByProduct.set(product.id, (soldByProduct.get(product.id) ?? 0) + line.quantity);
    await q.query(
      `UPDATE products p SET sold_count = p.sold_count + v.qty
         FROM unnest($1::uuid[], $2::int[]) AS v(id, qty) WHERE p.id = v.id`,
      [[...soldByProduct.keys()], [...soldByProduct.values()]]
    );

    /* 6. The customer (keyed by phone; name and address follow the latest order). */
    const customer = (
      await q.query<{ id: string }>(
        `INSERT INTO customers (phone, name, address) VALUES ($1, $2, $3)
         ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address, updated_at = now()
         RETURNING id`,
        [checkout.phone, checkout.name, addressWithoutNote(checkout.address)]
      )
    )[0];

    /* 7. The order and its snapshot lines. */
    const order = (
      await q.query<{ id: string }>(
        `INSERT INTO orders (serial_id, invoice_id, customer_id, order_name, order_phone, order_address, order_area,
                             payment_method, payment_status, order_status, subtotal_amount, shipping_charge, total_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'CASH', 'pending', 'pending', $8, $9, $10)
         RETURNING id`,
        [
          serial,
          invoiceId,
          customer.id,
          checkout.name,
          checkout.phone,
          checkout.address,
          checkout.area,
          fromCents(subtotalCents),
          fromCents(shippingCents),
          fromCents(subtotalCents + shippingCents),
        ]
      )
    )[0];

    const attributeRows = await q.query<{ variant_id: string; name: string; value: string }>(
      `SELECT pva.variant_id, a.name, av.value
         FROM product_variant_attributes pva
         JOIN attributes a ON a.id = pva.attribute_id
         JOIN attribute_values av ON av.id = pva.attribute_value_id
        WHERE pva.variant_id = ANY($1::uuid[])
        ORDER BY pva.variant_id, a.created_at, a.name`,
      [[...wanted.keys()]]
    );
    const attributesByVariant = new Map<string, { name: string; value: string }[]>();
    for (const r of attributeRows) {
      attributesByVariant.set(r.variant_id, [...(attributesByVariant.get(r.variant_id) ?? []), { name: r.name, value: r.value }]);
    }

    const snapshot = resolved.map(({ line, product, variant }, ord) => ({
      ord,
      product_id: product.id,
      product_variant_id: variant.id,
      product_name: product.name,
      product_slug: product.slug,
      product_image: product.thumbnail_image || product.gallery_images?.[0] || null,
      variant_sku: variant.sku,
      variant_image: variant.image || null,
      variant_attributes: attributesByVariant.get(variant.id) ?? [],
      quantity: line.quantity,
      price: variant.price,
      sale_price: variant.sale_price,
    }));
    await q.query(
      `INSERT INTO order_products (order_id, product_id, product_variant_id, product_name, product_slug, product_image,
                                   variant_sku, variant_image, variant_attributes, quantity, price, sale_price, created_at)
       SELECT $1, l.product_id, l.product_variant_id, l.product_name, l.product_slug, l.product_image,
              l.variant_sku, l.variant_image, l.variant_attributes, l.quantity, l.price, l.sale_price,
              now() + l.ord * interval '1 microsecond'
         FROM jsonb_to_recordset($2::jsonb) AS l(ord int, product_id uuid, product_variant_id uuid, product_name text,
              product_slug text, product_image text, variant_sku text, variant_image text, variant_attributes jsonb,
              quantity int, price numeric, sale_price numeric)
        ORDER BY l.ord`,
      [order.id, JSON.stringify(snapshot)]
    );

    const created = await loadOrder(q, order.id);
    if (!created) throw new ApiError("Something went wrong.", 500);
    return created;
  });
}

/* ------------------------------------------------------------------ */
/* Admin: list, summary, detail                                         */
/* ------------------------------------------------------------------ */

/** WHERE conditions for the order list (everything except pagination). */
function listConditions(ctx: HandlerContext): { where: string; params: unknown[] } {
  const where: string[] = [];
  const params: unknown[] = [];

  const search = ctx.query.search?.trim();
  if (search) {
    if (search.length > 100) throw new ApiError("Search must be 100 characters or fewer.", 400);
    params.push(`%${escapeLike(search)}%`);
    const p = `$${params.length}`;
    where.push(`(o.invoice_id ILIKE ${p} ESCAPE '\\' OR o.order_phone ILIKE ${p} ESCAPE '\\' OR o.order_name ILIKE ${p} ESCAPE '\\')`);
  }

  addDhakaDayRange(ctx.query, "o.created_at", where, params);

  const filter = parseFilter(ctx.query);
  const status = filter.status;
  if (status !== undefined && status !== null && status !== "") {
    if (!isOrderStatus(status)) throw new ApiError("Unknown order status in filter.", 400);
    params.push(status);
    where.push(`o.order_status = $${params.length}`);
  }
  const paymentStatus = filter.paymentStatus;
  if (paymentStatus !== undefined && paymentStatus !== null && paymentStatus !== "") {
    if (!isPaymentStatus(paymentStatus)) throw new ApiError("Unknown payment status in filter.", 400);
    params.push(paymentStatus);
    where.push(`o.payment_status = $${params.length}`);
  }

  return { where: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

async function listOrders(ctx: HandlerContext): Promise<HandlerResult> {
  const { page, limit, offset } = parsePaging(ctx.query);
  const sortKey = ctx.query.sort ?? "-createdAt";
  if (!Object.hasOwn(SORTS, sortKey)) throw new ApiError("Invalid sort.", 400);
  const { where, params } = listConditions(ctx);

  const [count, rows] = await Promise.all([
    db.query<{ n: number }>(`SELECT count(*)::int AS n FROM orders o ${where}`, params),
    db.query<Omit<OrderJson, "orderProducts" | "shipment">>(
      `SELECT ${ORDER_COLUMNS} FROM orders o ${where} ORDER BY ${SORTS[sortKey]} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);
  return { data: await attachLines(db, rows), pagination: pagination(count[0].n, page, limit) };
}

async function orderSummary(ctx: HandlerContext): Promise<HandlerResult> {
  const where: string[] = [];
  const params: unknown[] = [];
  addDhakaDayRange(ctx.query, "o.created_at", where, params);
  const rows = await db.query<{ status: string; n: number }>(
    `SELECT o.order_status AS status, count(*)::int AS n FROM orders o ${where.length ? `WHERE ${where.join(" AND ")}` : ""} GROUP BY o.order_status`,
    params
  );
  const statuses = emptyStatusCounts();
  let total = 0;
  for (const r of rows) {
    if (isOrderStatus(r.status)) statuses[r.status] = r.n;
    total += r.n;
  }
  return { data: { total, statuses } };
}

/* ------------------------------------------------------------------ */
/* Admin: status changes                                                */
/* ------------------------------------------------------------------ */

/**
 * Puts the stock of an order back (`restore`) or takes it again (`deduct`), and moves the products'
 * `sold_count` the same way. Only variants that still exist and track inventory are touched; lines of
 * deleted products or variants have nothing to adjust. Locks products then variants, each sorted by id
 * (the same order as checkout).
 */
async function adjustStock(q: Queryable, orderId: string, mode: "restore" | "deduct"): Promise<void> {
  const lines = await q.query<{ product_id: string | null; product_variant_id: string | null; qty: number }>(
    `SELECT product_id, product_variant_id, sum(quantity)::int AS qty
       FROM order_products WHERE order_id = $1 GROUP BY product_id, product_variant_id`,
    [orderId]
  );
  const perProduct = new Map<string, number>();
  const perVariant = new Map<string, number>();
  for (const l of lines) {
    if (l.product_id) perProduct.set(l.product_id, (perProduct.get(l.product_id) ?? 0) + l.qty);
    if (l.product_variant_id) perVariant.set(l.product_variant_id, (perVariant.get(l.product_variant_id) ?? 0) + l.qty);
  }

  const productIds = [...perProduct.keys()].sort();
  if (productIds.length > 0) {
    await q.query("SELECT id FROM products WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE", [productIds]);
  }
  const variantIds = [...perVariant.keys()].sort();
  if (variantIds.length > 0) {
    await q.query("SELECT id FROM product_variants WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE", [variantIds]);
    await q.query(
      `UPDATE product_variants pv
          SET quantity = ${mode === "restore" ? "pv.quantity + v.qty" : "GREATEST(pv.quantity - v.qty, 0)"}, updated_at = now()
         FROM unnest($1::uuid[], $2::int[]) AS v(id, qty)
        WHERE pv.id = v.id AND pv.is_inventory`,
      [[...perVariant.keys()], [...perVariant.values()]]
    );
  }
  if (productIds.length > 0) {
    await q.query(
      `UPDATE products p
          SET sold_count = ${mode === "restore" ? "GREATEST(p.sold_count - v.qty, 0)" : "p.sold_count + v.qty"}
         FROM unnest($1::uuid[], $2::int[]) AS v(id, qty)
        WHERE p.id = v.id`,
      [[...perProduct.keys()], [...perProduct.values()]]
    );
  }
}

/**
 * Moves an order to `status` inside the caller's transaction: puts stock back when it becomes void (cancelled,
 * returned) and takes it again when it leaves void. Returns the previous status, or null when the order does
 * not exist. Shared by the admin status route and courier status updates (src/server/modules/shipping.ts).
 */
export async function applyOrderStatus(
  q: Queryable,
  id: string,
  status: OrderStatusValue,
  opts: { adminId?: string | null; note?: string } = {}
): Promise<string | null> {
  const current = (
    await q.query<{ order_status: string; invoice_id: string }>("SELECT order_status, invoice_id FROM orders WHERE id = $1 FOR UPDATE", [id])
  )[0];
  if (!current) return null;
  if (current.order_status !== status) {
    const wasVoid = isVoidStatus(current.order_status);
    const willBeVoid = isVoidStatus(status);
    if (wasVoid !== willBeVoid) {
      await setStockContext(q, {
        reason: willBeVoid ? "sale_reversed" : "sale_reinstated",
        reference: current.invoice_id,
        note: opts.note ?? `Order ${current.order_status} → ${status}`,
        adminId: opts.adminId,
      });
      await adjustStock(q, id, willBeVoid ? "restore" : "deduct");
    }
    await q.query("UPDATE orders SET order_status = $2, updated_at = now() WHERE id = $1", [id, status]);
  }
  return current.order_status;
}

export { withRetry };

async function changeStatus(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.params.id;
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  const body = bodyObject(ctx.body);
  const status = body.status;
  if (!isOrderStatus(status)) throw new ApiError(`Status must be one of: ${ORDER_STATUSES.join(", ")}.`, 400);

  const order = await withRetry(() =>
    tx(async (q) => {
      if ((await applyOrderStatus(q, id, status, { adminId: ctx.admin?.id })) === null) throw new ApiError("Not found.", 404);
      return loadOrder(q, id);
    })
  );
  return { data: order, message: "Order status updated." };
}

async function changePaymentStatus(ctx: HandlerContext): Promise<HandlerResult> {
  const id = ctx.params.id;
  if (!isUuid(id)) throw new ApiError("Not found.", 404);
  const body = bodyObject(ctx.body);
  const paymentStatus = body.paymentStatus;
  if (!isPaymentStatus(paymentStatus)) throw new ApiError("Unknown payment status.", 400);

  const updated = await db.query<{ id: string }>(
    "UPDATE orders SET payment_status = $2, updated_at = now() WHERE id = $1 RETURNING id",
    [id, paymentStatus]
  );
  if (updated.length === 0) throw new ApiError("Not found.", 404);
  return { data: await loadOrder(db, id), message: "Payment status updated." };
}

export const routes: Route[] = [
  {
    // What a checkout screen needs (apps must not hard-code delivery charges).
    method: "GET",
    pattern: "/user-app/checkout/config",
    auth: "public",
    async handler() {
      return {
        data: {
          currency: "BDT",
          deliveryAreas: DELIVERY_AREAS.map((a) => ({ value: a.value, label: a.label, charge: a.charge })),
          paymentMethods: [{ value: "CASH", label: "Cash on delivery" }],
          phonePattern: PHONE_RE.source,
          maxLines: MAX_LINES,
          maxQuantityPerLine: MAX_QUANTITY,
          invoicePrefix: BRAND.invoicePrefix,
        },
      };
    },
  },
  {
    method: "POST",
    pattern: "/public/orders",
    auth: "public",
    async handler(ctx) {
      const order = await placeOrder(parseCheckout(ctx.body));
      return { status: 201, data: order, message: "Order placed." };
    },
  },
  { method: "GET", pattern: "/admin-app/orders", auth: "admin", handler: listOrders },
  { method: "GET", pattern: "/admin-app/orders/summary", auth: "admin", handler: orderSummary },
  {
    method: "GET",
    pattern: "/admin-app/orders/:id",
    auth: "admin",
    async handler(ctx) {
      const order = isUuid(ctx.params.id) ? await loadOrder(db, ctx.params.id) : null;
      if (!order) throw new ApiError("Not found.", 404);
      return { data: order };
    },
  },
  { method: "PATCH", pattern: "/admin-app/orders/:id/status", auth: "admin", handler: changeStatus },
  { method: "PATCH", pattern: "/admin-app/orders/:id/payment-status", auth: "admin", handler: changePaymentStatus },
];
