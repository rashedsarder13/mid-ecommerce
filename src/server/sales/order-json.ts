// Loads orders (with their snapshot lines) in the `BackendOrder` JSON shape (see src/lib/server/mappers.ts).
import type { Queryable } from "@/server/db";
import { currentShipments, type ShipmentJson } from "@/server/shipping/shipment-json";

export type OrderLineJson = {
  id: string;
  quantity: number;
  /** Regular (pre-discount) unit price at order time. */
  price: number;
  /** Unit price actually charged. */
  salePrice: number;
  product: { id: string; name: string; slug: string; thumbnailImage: string | null; galleryImages: string[] };
  productVariant: {
    id: string;
    sku: string | null;
    image: string | null;
    price: number;
    salePrice: number;
    variantAttributes: { attribute: { name: string }; attributeValue: { value: string } }[];
  } | null;
};

export type OrderJson = {
  id: string;
  invoiceId: string;
  serialId: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotalAmount: number;
  shippingCharge: number;
  totalAmount: number;
  orderAddress: string;
  orderPhone: string;
  orderName: string;
  orderArea: string | null;
  createdAt: string;
  updatedAt: string;
  orderProducts: OrderLineJson[];
  /** The live courier shipment (or the latest cancelled one), null before the order is shipped. */
  shipment: ShipmentJson | null;
};

/** Columns of an order row (no lines); `o` is the alias of `orders`. */
export const ORDER_COLUMNS = `o.id, o.invoice_id AS "invoiceId", o.serial_id AS "serialId",
  o.order_status AS "orderStatus", o.payment_status AS "paymentStatus", o.payment_method AS "paymentMethod",
  o.subtotal_amount::float8 AS "subtotalAmount", o.shipping_charge::float8 AS "shippingCharge",
  o.total_amount::float8 AS "totalAmount", o.order_address AS "orderAddress", o.order_phone AS "orderPhone",
  o.order_name AS "orderName", o.order_area AS "orderArea", iso(o.created_at) AS "createdAt", iso(o.updated_at) AS "updatedAt"`;

type OrderRow = Omit<OrderJson, "orderProducts" | "shipment">;

type LineRow = {
  order_id: string;
  id: string;
  quantity: number;
  price: number;
  sale_price: number;
  product_id: string | null;
  product_name: string;
  product_slug: string;
  product_image: string | null;
  product_variant_id: string | null;
  variant_sku: string | null;
  variant_image: string | null;
  variant_attributes: unknown;
};

function attributesOf(raw: unknown): { attribute: { name: string }; attributeValue: { value: string } }[] {
  let list = raw;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((a): a is { name: unknown; value: unknown } => !!a && typeof a === "object")
    .map((a) => ({ attribute: { name: String(a.name ?? "") }, attributeValue: { value: String(a.value ?? "") } }));
}

function lineJson(r: LineRow): OrderLineJson {
  return {
    id: r.id,
    quantity: r.quantity,
    price: r.price,
    salePrice: r.sale_price,
    product: {
      id: r.product_id ?? "",
      name: r.product_name,
      slug: r.product_slug,
      thumbnailImage: r.product_image,
      galleryImages: r.product_image ? [r.product_image] : [],
    },
    // Lines of a deleted variant keep their SKU, so the invoice still shows what was bought.
    productVariant:
      r.product_variant_id || r.variant_sku
        ? {
            id: r.product_variant_id ?? "",
            sku: r.variant_sku,
            image: r.variant_image,
            price: r.price,
            salePrice: r.sale_price,
            variantAttributes: attributesOf(r.variant_attributes),
          }
        : null,
  };
}

/** The lines of several orders in ONE query, grouped by order id and kept in insertion order. */
async function loadLines(q: Queryable, orderIds: string[]): Promise<Map<string, OrderLineJson[]>> {
  const byOrder = new Map<string, OrderLineJson[]>();
  if (orderIds.length === 0) return byOrder;
  const rows = await q.query<LineRow>(
    `SELECT op.order_id, op.id, op.quantity, op.price::float8 AS price, op.sale_price::float8 AS sale_price,
            op.product_id, op.product_name, op.product_slug, op.product_image,
            op.product_variant_id, op.variant_sku, op.variant_image, op.variant_attributes
       FROM order_products op
      WHERE op.order_id = ANY($1::uuid[])
      ORDER BY op.created_at, op.id`,
    [orderIds]
  );
  for (const row of rows) {
    const list = byOrder.get(row.order_id) ?? [];
    list.push(lineJson(row));
    byOrder.set(row.order_id, list);
  }
  return byOrder;
}

/** Adds the lines and current shipment to already-selected order rows (two extra queries, no matter how many orders). */
export async function attachLines(q: Queryable, rows: OrderRow[]): Promise<OrderJson[]> {
  const ids = rows.map((r) => r.id);
  const [lines, shipments] = await Promise.all([loadLines(q, ids), currentShipments(q, ids)]);
  return rows.map((r) => ({ ...r, orderProducts: lines.get(r.id) ?? [], shipment: shipments.get(r.id) ?? null }));
}

/** One order with its lines, or null (also for a value that is not a UUID). */
export async function loadOrder(q: Queryable, id: string): Promise<OrderJson | null> {
  const rows = await q.query<OrderRow>(`SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.id = $1`, [id]);
  if (rows.length === 0) return null;
  return (await attachLines(q, rows))[0];
}
