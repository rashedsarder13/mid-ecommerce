// Shipments: booking a parcel with a courier, keeping its status current (manual sync, scheduled sync and
// courier webhooks) and moving the order along with it:
//   booked                       -> order "shipped" (when it was pending / on hold / confirmed / processing)
//   delivered, partial_delivered -> order "delivered" (+ payment "paid" when it was still pending)
//   returned                     -> order "returned" (stock is put back, see applyOrderStatus)
// Courier calls happen outside database transactions so a slow courier never holds row locks.
import { COURIER_LABELS, provider } from "@/server/couriers";
import {
  FINAL_SHIPMENT_STATUSES,
  normalizeStatus,
  SHIPMENT_STATUS_LABELS,
  SHIPMENT_STATUSES,
  isShipmentStatus,
  type ShipmentStatus,
} from "@/server/couriers/status";
import { isCourierCode, type BookingInput, type CourierCode } from "@/server/couriers/types";
import { db, tx } from "@/server/db";
import { ApiError, bodyObject, isUuid, pgErrorCode, str } from "@/server/http";
import { applyOrderStatus, withRetry } from "@/server/modules/orders";
import type { OrderStatusValue } from "@/server/sales/status";
import { loadShipment, refOf, SHIPMENT_COLUMNS, SHIPMENT_FROM, type ShipmentJson, type ShipmentRow } from "@/server/shipping/shipment-json";

export type { ShipmentJson };

const NOTE_MARKER = "\nNote: ";
const PHONE_RE = /^01[3-9]\d{8}$/;
const PRE_SHIP_STATUSES = ["pending", "on_hold", "confirmed", "processing"];
const NOT_SHIPPABLE = ["cancelled", "returned", "delivered", "completed"];

/* ------------------------------------------------------------------ */
/* Booking                                                              */
/* ------------------------------------------------------------------ */

type OrderForShipping = {
  id: string;
  invoice_id: string;
  order_name: string;
  order_phone: string;
  order_address: string;
  order_status: string;
  payment_status: string;
  total_amount: string;
  subtotal_amount: string;
  items: string | null;
  item_count: number;
  booked: number;
  active: number;
};

async function orderForShipping(orderId: string): Promise<OrderForShipping> {
  const order = await db.one<OrderForShipping>(
    `SELECT o.id, o.invoice_id, o.order_name, o.order_phone, o.order_address, o.order_status, o.payment_status,
            o.total_amount::text AS total_amount, o.subtotal_amount::text AS subtotal_amount,
            (SELECT string_agg(op.quantity || 'x ' || op.product_name
                     || COALESCE(' (' || (SELECT string_agg(a->>'value', ' / ') FROM jsonb_array_elements(op.variant_attributes) a) || ')', ''),
                     ', ' ORDER BY op.created_at)
               FROM order_products op WHERE op.order_id = o.id) AS items,
            (SELECT COALESCE(sum(quantity), 0)::int FROM order_products WHERE order_id = o.id) AS item_count,
            (SELECT count(*)::int FROM shipments WHERE order_id = o.id) AS booked,
            (SELECT count(*)::int FROM shipments WHERE order_id = o.id AND is_active) AS active
       FROM orders o WHERE o.id = $1`,
    [orderId]
  );
  if (!order) throw new ApiError("Order not found.", 404);
  return order;
}

const addressOnly = (orderAddress: string) => {
  const i = orderAddress.indexOf(NOTE_MARKER);
  return (i === -1 ? orderAddress : orderAddress.slice(0, i)).trim();
};
const deliveryNote = (orderAddress: string) => {
  const i = orderAddress.indexOf(NOTE_MARKER);
  return i === -1 ? null : orderAddress.slice(i + NOTE_MARKER.length).trim() || null;
};

function money(o: Record<string, unknown>, key: string, label: string): number | undefined {
  const v = o[key];
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 10_000_000) throw new ApiError(`${label} must be a number from 0 to 10000000.`, 400);
  return Math.round(v * 100) / 100;
}

type BookingRequest = {
  courier: CourierCode;
  input: Omit<BookingInput, "merchantRef">;
  manual: { courierName: string | null; consignmentId: string | null; trackingCode: string | null; trackingUrl: string | null } | null;
};

function parseBooking(raw: unknown, order: OrderForShipping): BookingRequest {
  const body = bodyObject(raw);
  const courier = body.courier;
  if (!isCourierCode(courier)) throw new ApiError("Choose a courier: steadfast, pathao, redx or manual.", 400);

  const recipientName = str(body, "recipientName", { max: 100, label: "recipient name" }) || order.order_name;
  const recipientPhone = str(body, "recipientPhone", { label: "recipient phone" }) || order.order_phone;
  if (!PHONE_RE.test(recipientPhone)) throw new ApiError("Recipient phone must be an 11-digit mobile number, e.g. 01712345678.", 400);
  const recipientAddress = str(body, "recipientAddress", { max: 500, label: "recipient address" }) || addressOnly(order.order_address);
  if (recipientAddress.length < 10) throw new ApiError("The delivery address is too short for the courier (at least 10 characters).", 400);

  const total = Number(order.total_amount);
  const codAmount = money(body, "codAmount", "Cash to collect") ?? (order.payment_status === "paid" ? 0 : total);
  const weightKg = body.weightKg === undefined || body.weightKg === null ? 0.5 : body.weightKg;
  if (typeof weightKg !== "number" || !Number.isFinite(weightKg) || weightKg < 0.1 || weightKg > 30) throw new ApiError("Weight must be 0.1 to 30 kg.", 400);
  const note = str(body, "note", { max: 500 }) ?? deliveryNote(order.order_address);
  const itemDescription = str(body, "itemDescription", { max: 500, label: "item description" }) || order.items?.slice(0, 250) || null;

  const options = body.options === undefined || body.options === null ? {} : body.options;
  if (typeof options !== "object" || Array.isArray(options)) throw new ApiError("options must be an object.", 400);

  let manual: BookingRequest["manual"] = null;
  let parsedOptions: Record<string, unknown> = {};
  if (courier === "manual") {
    const m = options as Record<string, unknown>;
    const trackingUrl = str(m, "trackingUrl", { max: 500, label: "tracking link" }) || null;
    if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) throw new ApiError("Tracking link must start with http:// or https://.", 400);
    manual = {
      courierName: str(m, "courierName", { max: 60, label: "courier name" }) || null,
      consignmentId: str(m, "consignmentId", { max: 64, label: "consignment id" }) || null,
      trackingCode: str(m, "trackingCode", { max: 64, label: "tracking code" }) || null,
      trackingUrl,
    };
  } else {
    parsedOptions = provider(courier)!.parseOptions(options as Record<string, unknown>);
  }

  return {
    courier,
    manual,
    input: {
      recipientName,
      recipientPhone,
      recipientAddress,
      codAmount,
      declaredValue: Number(order.subtotal_amount),
      note: note || null,
      itemDescription,
      itemQuantity: Math.max(1, order.item_count),
      weightKg: Math.round(weightKg * 100) / 100,
      options: parsedOptions,
    },
  };
}

/** Books a parcel for an order (or records a manual courier's tracking) and marks the order shipped. */
export async function bookShipment(orderId: string, rawBody: unknown, adminId: string | null): Promise<ShipmentJson> {
  if (!isUuid(orderId)) throw new ApiError("Order not found.", 404);
  const order = await orderForShipping(orderId);
  if (NOT_SHIPPABLE.includes(order.order_status)) throw new ApiError(`This order is ${order.order_status}; it cannot be shipped.`, 400);
  if (order.active > 0) throw new ApiError("This order already has an active shipment. Cancel it before booking another one.", 409);
  const request = parseBooking(rawBody, order);
  const merchantRef = order.booked === 0 ? order.invoice_id : `${order.invoice_id}-${order.booked + 1}`;

  let booked: { consignmentId: string | null; trackingCode: string | null; courierStatus: string; deliveryFee: number | null; trackingUrl: string | null; raw: unknown };
  if (request.manual) {
    booked = { ...request.manual, courierStatus: "booked", deliveryFee: null, raw: null };
  } else {
    const p = provider(request.courier)!;
    if (!p.info().configured) throw new ApiError(`${p.label} is not set up. Add ${p.info().missing.join(", ")} to the environment.`, 400);
    booked = { ...(await p.book({ ...request.input, merchantRef })), trackingUrl: null };
  }
  const status: ShipmentStatus = request.manual ? "pending" : normalizeStatus(request.courier, booked.courierStatus);

  try {
    const id = await withRetry(() =>
      tx(async (q) => {
        const [row] = await q.query<{ id: string }>(
          `INSERT INTO shipments (order_id, courier, courier_name, consignment_id, tracking_code, tracking_url, merchant_ref, status, courier_status,
                                  cod_amount, delivery_fee, weight_kg, note, created_by, last_synced_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now()) RETURNING id`,
          [
            orderId, request.courier, request.manual?.courierName ?? null, booked.consignmentId, booked.trackingCode, booked.trackingUrl,
            merchantRef, status, booked.courierStatus, request.input.codAmount, booked.deliveryFee, request.input.weightKg, request.input.note, adminId,
          ]
        );
        await q.query(
          "INSERT INTO shipment_events (shipment_id, status, courier_status, message, source, payload) VALUES ($1, $2, $3, $4, 'booking', $5::jsonb)",
          [row.id, status, booked.courierStatus, `Booked with ${COURIER_LABELS[request.courier]}${booked.trackingCode ? ` (tracking ${booked.trackingCode})` : ""}.`, JSON.stringify(booked.raw ?? null)]
        );
        const current = (await q.query<{ order_status: string }>("SELECT order_status FROM orders WHERE id = $1", [orderId]))[0];
        if (current && PRE_SHIP_STATUSES.includes(current.order_status)) {
          await applyOrderStatus(q, orderId, "shipped", { adminId, note: "Handed to courier" });
        }
        return row.id;
      })
    );
    return (await loadShipment(db, id))!;
  } catch (err) {
    if (pgErrorCode(err) === "23505") {
      throw new ApiError(
        `Another shipment was booked for this order at the same moment.${booked.consignmentId ? ` Cancel consignment ${booked.consignmentId} in the courier portal.` : ""}`,
        409
      );
    }
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* Status updates (sync, webhook, admin)                                */
/* ------------------------------------------------------------------ */

type Update = {
  courierStatus: string | null;
  status: ShipmentStatus;
  message?: string | null;
  deliveryFee?: number | null;
  source: "sync" | "webhook" | "admin";
  payload?: unknown;
  adminId?: string | null;
};

/** The order status a shipment status implies, or null for "leave the order alone". */
function orderTargetFor(status: ShipmentStatus, current: string): OrderStatusValue | null {
  if (status === "delivered" || status === "partial_delivered") {
    return ["delivered", "completed", "cancelled", "returned"].includes(current) ? null : "delivered";
  }
  if (status === "returned") return ["returned", "cancelled"].includes(current) ? null : "returned";
  return null;
}

/** Applies a status update to a shipment (and its order) in one transaction. Returns the updated shipment. */
export async function recordUpdate(shipmentId: string, update: Update): Promise<ShipmentJson | null> {
  await withRetry(() =>
    tx(async (q) => {
      const s = (
        await q.query<{ order_id: string; status: ShipmentStatus; courier_status: string | null; is_active: boolean; courier: string }>(
          "SELECT order_id, status, courier_status, is_active, courier FROM shipments WHERE id = $1 FOR UPDATE",
          [shipmentId]
        )
      )[0];
      if (!s) return;
      // "unknown" never overwrites a known status (e.g. a webhook event we cannot interpret).
      const status = update.status === "unknown" && s.status !== "unknown" ? s.status : update.status;
      const changed = status !== s.status || (update.courierStatus ?? null) !== s.courier_status;

      if (changed || update.source !== "sync") {
        await q.query(
          "INSERT INTO shipment_events (shipment_id, status, courier_status, message, source, payload) VALUES ($1, $2, $3, $4, $5, $6::jsonb)",
          [shipmentId, status, update.courierStatus, update.message ?? null, update.source, JSON.stringify(update.payload ?? null)]
        );
      }
      await q.query(
        `UPDATE shipments SET status = $2, courier_status = COALESCE($3, courier_status), delivery_fee = COALESCE($4, delivery_fee),
                last_synced_at = now(), last_error = NULL, updated_at = CASE WHEN $5 THEN now() ELSE updated_at END
          WHERE id = $1`,
        [shipmentId, status, update.courierStatus, update.deliveryFee ?? null, changed]
      );

      if (s.is_active && status !== s.status) {
        const order = (await q.query<{ order_status: string; payment_status: string }>("SELECT order_status, payment_status FROM orders WHERE id = $1", [s.order_id]))[0];
        const target = order ? orderTargetFor(status, order.order_status) : null;
        if (target) {
          await applyOrderStatus(q, s.order_id, target, { adminId: update.adminId, note: `Courier update: ${SHIPMENT_STATUS_LABELS[status]}` });
        }
        // Cash on delivery: a delivered parcel means the rider collected the money.
        if (status === "delivered" && order?.payment_status === "pending") {
          await q.query("UPDATE orders SET payment_status = 'paid', updated_at = now() WHERE id = $1", [s.order_id]);
        }
      }
    })
  );
  return loadShipment(db, shipmentId);
}

async function shipmentRow(id: string): Promise<ShipmentRow> {
  if (!isUuid(id)) throw new ApiError("Shipment not found.", 404);
  const row = (await db.query<ShipmentRow>(`SELECT ${SHIPMENT_COLUMNS} ${SHIPMENT_FROM} WHERE s.id = $1`, [id]))[0];
  if (!row) throw new ApiError("Shipment not found.", 404);
  return row;
}

/** Asks the courier for the parcel's current status and records it. */
export async function syncShipment(id: string, adminId: string | null = null): Promise<ShipmentJson> {
  const row = await shipmentRow(id);
  const p = provider(row.courier);
  if (!p) throw new ApiError("Manual shipments have no courier to ask. Update the status by hand.", 400);
  try {
    const result = await p.status(refOf(row));
    return (await recordUpdate(id, {
      courierStatus: result.courierStatus,
      status: normalizeStatus(row.courier, result.courierStatus),
      message: result.message ?? null,
      deliveryFee: result.deliveryFee ?? null,
      source: "sync",
      payload: result.raw,
      adminId,
    }))!;
  } catch (err) {
    const message = err instanceof ApiError ? err.message : "Status check failed.";
    await db.query("UPDATE shipments SET last_error = $2, last_synced_at = now() WHERE id = $1", [id, message.slice(0, 500)]);
    throw err;
  }
}

/** Syncs the live, unfinished shipments that were checked longest ago (for a scheduled job). */
export async function syncOpenShipments(limit = 40): Promise<{ checked: number; updated: number; failed: { id: string; error: string }[] }> {
  const rows = await db.query<{ id: string; status: string; courier_status: string | null }>(
    `SELECT id, status, courier_status FROM shipments
      WHERE is_active AND courier <> 'manual' AND status NOT IN ('delivered', 'partial_delivered', 'returned', 'cancelled')
      ORDER BY last_synced_at NULLS FIRST LIMIT $1`,
    [Math.min(Math.max(1, limit), 200)]
  );
  const failed: { id: string; error: string }[] = [];
  let updated = 0;
  // A few at a time: polite to the couriers, still quick.
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(
      rows.slice(i, i + 4).map(async (r) => {
        try {
          const s = await syncShipment(r.id);
          if (s.status !== r.status || s.courierStatus !== r.courier_status) updated++;
        } catch (err) {
          failed.push({ id: r.id, error: err instanceof Error ? err.message : "Status check failed." });
        }
      })
    );
  }
  return { checked: rows.length, updated, failed };
}

/** Admin override of a shipment's status (the only way to move a manual courier's parcel along). */
export async function setShipmentStatus(id: string, rawBody: unknown, adminId: string | null): Promise<ShipmentJson> {
  await shipmentRow(id);
  const body = bodyObject(rawBody);
  if (!isShipmentStatus(body.status)) throw new ApiError(`Status must be one of: ${SHIPMENT_STATUSES.join(", ")}.`, 400);
  const message = str(body, "message", { max: 500 }) || "Status set by admin.";
  return (await recordUpdate(id, { courierStatus: null, status: body.status, message, source: "admin", adminId }))!;
}

/**
 * Cancels a shipment on the shop's side so the order can be booked again. Couriers do not offer a common
 * cancel API, so the parcel must also be cancelled in the courier's portal if it was not picked up yet.
 */
export async function cancelShipment(id: string, rawBody: unknown, adminId: string | null): Promise<ShipmentJson> {
  const row = await shipmentRow(id);
  if (!row.isActive) throw new ApiError("This shipment is already cancelled.", 400);
  const reason = rawBody && typeof rawBody === "object" ? str(rawBody as Record<string, unknown>, "reason", { max: 500 }) : undefined;
  await tx(async (q) => {
    const final = (FINAL_SHIPMENT_STATUSES as readonly string[]).includes(row.status);
    await q.query(`UPDATE shipments SET is_active = false, status = CASE WHEN $2 THEN status ELSE 'cancelled' END, updated_at = now() WHERE id = $1`, [id, final]);
    await q.query("INSERT INTO shipment_events (shipment_id, status, message, source) VALUES ($1, $2, $3, 'admin')", [
      id,
      final ? row.status : "cancelled",
      reason || "Cancelled by admin.",
    ]);
    // A parcel that never left: the order goes back to processing so it can be booked again.
    if (!final && row.orderStatus === "shipped") await applyOrderStatus(q, row.orderId, "processing", { adminId, note: "Shipment cancelled" });
  });
  return (await loadShipment(db, id))!;
}

/** Finds the shipment a courier is talking about (webhooks). */
export async function findShipment(courier: CourierCode, ids: { consignmentId?: string | null; trackingCode?: string | null; merchantRef?: string | null }): Promise<string | null> {
  const clauses: string[] = [];
  const params: unknown[] = [courier];
  if (ids.consignmentId) {
    params.push(ids.consignmentId);
    clauses.push(`consignment_id = $${params.length}`);
  }
  if (ids.trackingCode) {
    params.push(ids.trackingCode);
    clauses.push(`tracking_code = $${params.length}`);
  }
  if (ids.merchantRef) {
    params.push(ids.merchantRef);
    clauses.push(`merchant_ref = $${params.length}`);
  }
  if (clauses.length === 0) return null;
  const row = await db.one<{ id: string }>(
    `SELECT id FROM shipments WHERE courier = $1 AND (${clauses.join(" OR ")}) ORDER BY is_active DESC, created_at DESC LIMIT 1`,
    params
  );
  return row?.id ?? null;
}
