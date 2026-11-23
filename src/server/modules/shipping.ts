// Shipping endpoints: courier setup and location lookups, booking parcels for orders (one or in bulk),
// shipment lists, status sync/override/cancel, and the public order tracking used by the storefront and apps.
import { courierInfos, provider } from "@/server/couriers";
import { pathaoAreas, pathaoCities, pathaoStores, pathaoZones } from "@/server/couriers/pathao";
import { redxAreas } from "@/server/couriers/redx";
import { isShipmentStatus, SHIPMENT_STATUS_LABELS, SHIPMENT_STATUSES } from "@/server/couriers/status";
import { isCourierCode } from "@/server/couriers/types";
import { db } from "@/server/db";
import { ApiError, bodyObject, isUuid, pagination, parsePaging, type HandlerContext, type HandlerResult, type Route } from "@/server/http";
import { hitRateLimit } from "@/server/rate-limit";
import { addDhakaDayRange, escapeLike } from "@/server/sales/filters";
import { bookShipment, cancelShipment, setShipmentStatus, syncOpenShipments, syncShipment } from "@/server/shipping/service";
import { loadShipment, orderShipments, SHIPMENT_COLUMNS, SHIPMENT_FROM, shipmentJson, type ShipmentRow } from "@/server/shipping/shipment-json";

const PHONE_RE = /^01[3-9]\d{8}$/;
const MAX_BULK = 50;
const TRACK_LIMIT = { limit: 30, windowSeconds: 600 };

const idParam = (raw: string, label: string): number => {
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) throw new ApiError(`Invalid ${label}.`, 400);
  return Number(raw);
};

/* ------------------------------------------------------------------ */
/* Shipment list                                                        */
/* ------------------------------------------------------------------ */

const SORTS: Record<string, string> = {
  "-createdAt": "s.created_at DESC",
  createdAt: "s.created_at ASC",
  "-updatedAt": "s.updated_at DESC",
};

async function listShipments(ctx: HandlerContext): Promise<HandlerResult> {
  const { page, limit, offset } = parsePaging(ctx.query);
  const sortKey = ctx.query.sort ?? "-createdAt";
  if (!Object.hasOwn(SORTS, sortKey)) throw new ApiError("Invalid sort.", 400);
  const where: string[] = [];
  const params: unknown[] = [];
  const bind = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };

  if (ctx.query.courier) {
    if (!isCourierCode(ctx.query.courier)) throw new ApiError("Unknown courier.", 400);
    where.push(`s.courier = ${bind(ctx.query.courier)}`);
  }
  if (ctx.query.status) {
    if (ctx.query.status === "open") where.push("s.status NOT IN ('delivered', 'partial_delivered', 'returned', 'cancelled')");
    else if (!isShipmentStatus(ctx.query.status)) throw new ApiError(`Status must be open or one of: ${SHIPMENT_STATUSES.join(", ")}.`, 400);
    else where.push(`s.status = ${bind(ctx.query.status)}`);
  }
  if (ctx.query.active !== "all") where.push(ctx.query.active === "false" ? "NOT s.is_active" : "s.is_active");
  const search = ctx.query.search?.trim();
  if (search) {
    if (search.length > 100) throw new ApiError("Search must be 100 characters or fewer.", 400);
    const p = bind(`%${escapeLike(search)}%`);
    where.push(
      `(o.invoice_id ILIKE ${p} ESCAPE '\\' OR o.order_phone ILIKE ${p} ESCAPE '\\' OR o.order_name ILIKE ${p} ESCAPE '\\'
        OR s.consignment_id ILIKE ${p} ESCAPE '\\' OR s.tracking_code ILIKE ${p} ESCAPE '\\')`
    );
  }
  addDhakaDayRange(ctx.query, "s.created_at", where, params);
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [count, rows] = await Promise.all([
    db.query<{ n: number }>(`SELECT count(*)::int AS n ${SHIPMENT_FROM} ${whereSql}`, params),
    db.query<ShipmentRow>(`SELECT ${SHIPMENT_COLUMNS} ${SHIPMENT_FROM} ${whereSql} ORDER BY ${SORTS[sortKey]} LIMIT ${limit} OFFSET ${offset}`, params),
  ]);
  return { data: rows.map((r) => shipmentJson(r, true)), pagination: pagination(count[0].n, page, limit) };
}

async function shipmentStats(): Promise<HandlerResult> {
  const totals = await db.query<{ status: string; n: number; cod: number }>(
    `SELECT s.status, count(*)::int AS n, COALESCE(sum(s.cod_amount), 0)::float8 AS cod FROM shipments s WHERE s.is_active GROUP BY s.status`
  );
  const byStatus = Object.fromEntries(SHIPMENT_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  let codPending = 0;
  let codCollected = 0;
  for (const t of totals) {
    byStatus[t.status] = t.n;
    if (t.status === "delivered" || t.status === "partial_delivered") codCollected += t.cod;
    else if (t.status !== "returned" && t.status !== "cancelled") codPending += t.cod;
  }
  return { data: { byStatus, open: byStatus.pending + byStatus.in_transit + byStatus.on_hold + byStatus.unknown, codPending, codCollected } };
}

/* ------------------------------------------------------------------ */
/* Bulk booking                                                         */
/* ------------------------------------------------------------------ */

async function bulkBook(ctx: HandlerContext): Promise<HandlerResult> {
  const body = bodyObject(ctx.body);
  const ids = body.orderIds;
  if (!Array.isArray(ids) || ids.length === 0) throw new ApiError("Choose at least one order.", 400);
  if (ids.length > MAX_BULK) throw new ApiError(`You can book at most ${MAX_BULK} orders at a time.`, 400);
  if (!ids.every(isUuid)) throw new ApiError("orderIds must be order UUIDs.", 400);
  if (body.courier === "redx") throw new ApiError("RedX needs a delivery area per parcel. Book RedX orders one at a time.", 400);
  const shared: Record<string, unknown> = { ...body };
  delete shared.orderIds;

  const results: { orderId: string; ok: boolean; shipment?: unknown; error?: string }[] = [];
  // One after another: couriers rate-limit bursts, and each booking is independent.
  for (const orderId of [...new Set(ids as string[])]) {
    try {
      results.push({ orderId, ok: true, shipment: await bookShipment(orderId, shared, ctx.admin?.id ?? null) });
    } catch (err) {
      results.push({ orderId, ok: false, error: err instanceof ApiError ? err.message : "Booking failed." });
    }
  }
  const okCount = results.filter((r) => r.ok).length;
  return {
    data: { booked: okCount, failed: results.length - okCount, results },
    message: `${okCount} of ${results.length} ${results.length === 1 ? "order" : "orders"} booked.`,
  };
}

/* ------------------------------------------------------------------ */
/* Public order tracking                                                */
/* ------------------------------------------------------------------ */

async function trackOrder(ctx: HandlerContext): Promise<HandlerResult> {
  const invoiceId = ctx.query.invoiceId?.trim().toUpperCase() ?? "";
  const phone = ctx.query.phone?.trim() ?? "";
  if (!/^[A-Z]{1,10}\d{1,10}$/.test(invoiceId)) throw new ApiError("Enter your order number, e.g. SUT1001.", 400);
  if (!PHONE_RE.test(phone)) throw new ApiError("Enter the 11-digit mobile number used for the order.", 400);
  if (ctx.ip && (await hitRateLimit("order-track", ctx.ip, TRACK_LIMIT))) {
    throw new ApiError("Too many tracking requests. Please wait a few minutes and try again.", 429);
  }

  const order = await db.one<{
    id: string;
    invoiceId: string;
    orderStatus: string;
    paymentStatus: string;
    paymentMethod: string;
    subtotalAmount: number;
    shippingCharge: number;
    totalAmount: number;
    orderArea: string | null;
    createdAt: string;
    updatedAt: string;
  }>(
    `SELECT id, invoice_id AS "invoiceId", order_status AS "orderStatus", payment_status AS "paymentStatus", payment_method AS "paymentMethod",
            subtotal_amount::float8 AS "subtotalAmount", shipping_charge::float8 AS "shippingCharge", total_amount::float8 AS "totalAmount",
            order_area AS "orderArea", iso(created_at) AS "createdAt", iso(updated_at) AS "updatedAt"
       FROM orders WHERE invoice_id = $1 AND order_phone = $2`,
    [invoiceId, phone]
  );
  // Same answer for "no such order" and "wrong phone", so the endpoint cannot be used to probe order numbers.
  if (!order) throw new ApiError("We could not find an order with that number and phone.", 404);
  const { id: orderId, ...publicOrder } = order;

  const [items, shipments] = await Promise.all([
    db.query(
      `SELECT product_name AS name, product_slug AS slug, COALESCE(variant_image, product_image) AS image, variant_sku AS sku,
              (SELECT string_agg(a->>'value', ' / ') FROM jsonb_array_elements(variant_attributes) a) AS "variantName",
              quantity, sale_price::float8 AS "salePrice"
         FROM order_products WHERE order_id = $1 ORDER BY created_at, id`,
      [orderId]
    ),
    orderShipments(db, orderId),
  ]);
  const shipment = shipments.find((s) => s.isActive) ?? null;
  return {
    data: {
      ...publicOrder,
      items,
      shipment: shipment && {
        courier: shipment.courier,
        courierLabel: shipment.courierLabel,
        trackingCode: shipment.trackingCode,
        trackingUrl: shipment.trackingUrl,
        status: shipment.status,
        statusLabel: shipment.statusLabel,
        updatedAt: shipment.updatedAt,
        events: (shipment.events ?? []).map((e) => ({ status: e.status, statusLabel: e.statusLabel, message: e.message, createdAt: e.createdAt })),
      },
    },
  };
}

export const routes: Route[] = [
  /* ---------- couriers ---------- */
  {
    method: "GET",
    pattern: "/admin-app/couriers",
    auth: "admin",
    async handler() {
      return {
        data: [
          ...courierInfos(),
          { code: "manual", label: "Other courier", configured: true, missing: [], webhookConfigured: false, supportsBalance: false, bookingFields: [
            { name: "courierName", label: "Courier name", required: false },
            { name: "trackingCode", label: "Tracking code", required: false },
            { name: "consignmentId", label: "Consignment id", required: false },
            { name: "trackingUrl", label: "Tracking link", required: false },
          ] },
        ],
      };
    },
  },
  {
    method: "GET",
    pattern: "/admin-app/couriers/:courier/balance",
    auth: "admin",
    async handler(ctx) {
      const p = provider(ctx.params.courier);
      if (!p) throw new ApiError("Unknown courier.", 404);
      if (!p.balance) throw new ApiError(`${p.label} does not report a balance.`, 400);
      return { data: { courier: p.code, balance: await p.balance() } };
    },
  },
  { method: "GET", pattern: "/admin-app/couriers/pathao/stores", auth: "admin", handler: async () => ({ data: await pathaoStores() }) },
  { method: "GET", pattern: "/admin-app/couriers/pathao/cities", auth: "admin", handler: async () => ({ data: await pathaoCities() }) },
  {
    method: "GET",
    pattern: "/admin-app/couriers/pathao/cities/:cityId/zones",
    auth: "admin",
    handler: async (ctx) => ({ data: await pathaoZones(idParam(ctx.params.cityId, "city")) }),
  },
  {
    method: "GET",
    pattern: "/admin-app/couriers/pathao/zones/:zoneId/areas",
    auth: "admin",
    handler: async (ctx) => ({ data: await pathaoAreas(idParam(ctx.params.zoneId, "zone")) }),
  },
  {
    method: "GET",
    pattern: "/admin-app/couriers/redx/areas",
    auth: "admin",
    async handler(ctx) {
      const postCode = ctx.query.postCode?.trim();
      if (postCode && !/^\d{4}$/.test(postCode)) throw new ApiError("Post code must be 4 digits.", 400);
      return { data: await redxAreas({ postCode, district: ctx.query.district?.trim().slice(0, 50) }) };
    },
  },

  /* ---------- shipments ---------- */
  { method: "GET", pattern: "/admin-app/shipments", auth: "admin", handler: listShipments },
  { method: "GET", pattern: "/admin-app/shipments/stats", auth: "admin", handler: shipmentStats },
  { method: "POST", pattern: "/admin-app/shipments/bulk", auth: "admin", handler: bulkBook },
  {
    method: "POST",
    pattern: "/admin-app/shipments/sync",
    auth: "admin",
    async handler(ctx) {
      const limit = ctx.query.limit ? Number(ctx.query.limit) : 40;
      const result = await syncOpenShipments(Number.isInteger(limit) ? limit : 40);
      return { data: result, message: `Checked ${result.checked} shipments, ${result.updated} changed${result.failed.length ? `, ${result.failed.length} failed` : ""}.` };
    },
  },
  {
    method: "GET",
    pattern: "/admin-app/shipments/:id",
    auth: "admin",
    async handler(ctx) {
      const s = isUuid(ctx.params.id) ? await loadShipment(db, ctx.params.id) : null;
      if (!s) throw new ApiError("Shipment not found.", 404);
      return { data: s };
    },
  },
  {
    method: "POST",
    pattern: "/admin-app/shipments/:id/sync",
    auth: "admin",
    handler: async (ctx) => ({ data: await syncShipment(ctx.params.id, ctx.admin?.id ?? null), message: "Status refreshed." }),
  },
  {
    method: "PATCH",
    pattern: "/admin-app/shipments/:id/status",
    auth: "admin",
    handler: async (ctx) => ({ data: await setShipmentStatus(ctx.params.id, ctx.body, ctx.admin?.id ?? null), message: "Shipment status updated." }),
  },
  {
    method: "POST",
    pattern: "/admin-app/shipments/:id/cancel",
    auth: "admin",
    handler: async (ctx) => ({ data: await cancelShipment(ctx.params.id, ctx.body, ctx.admin?.id ?? null), message: "Shipment cancelled." }),
  },
  {
    method: "GET",
    pattern: "/admin-app/orders/:id/shipments",
    auth: "admin",
    async handler(ctx) {
      if (!isUuid(ctx.params.id)) throw new ApiError("Order not found.", 404);
      return { data: await orderShipments(db, ctx.params.id) };
    },
  },
  {
    method: "POST",
    pattern: "/admin-app/orders/:id/shipments",
    auth: "admin",
    async handler(ctx) {
      const shipment = await bookShipment(ctx.params.id, ctx.body, ctx.admin?.id ?? null);
      return { status: 201, data: shipment, message: `Booked with ${shipment.courierLabel}.` };
    },
  },
  {
    method: "GET",
    pattern: "/admin-app/shipments/statuses",
    auth: "admin",
    async handler() {
      return { data: SHIPMENT_STATUSES.map((value) => ({ value, label: SHIPMENT_STATUS_LABELS[value] })) };
    },
  },

  /* ---------- public ---------- */
  { method: "GET", pattern: "/public/orders/track", auth: "public", handler: trackOrder },
];
