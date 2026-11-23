// The JSON shape of shipments (and their events) and the queries that build it. Read-only: no imports from the
// orders module, so order reads (src/server/sales/order-json.ts) can embed the current shipment.
import { COURIER_LABELS, provider } from "@/server/couriers";
import { SHIPMENT_STATUS_LABELS, type ShipmentStatus } from "@/server/couriers/status";
import type { CourierCode, ShipmentRef } from "@/server/couriers/types";
import type { Queryable } from "@/server/db";

export type ShipmentEventJson = {
  id: number;
  status: ShipmentStatus;
  statusLabel: string;
  courierStatus: string | null;
  message: string | null;
  source: "booking" | "sync" | "webhook" | "admin";
  createdAt: string;
};

export type ShipmentJson = {
  id: string;
  orderId: string;
  courier: CourierCode;
  courierLabel: string;
  consignmentId: string | null;
  trackingCode: string | null;
  trackingUrl: string | null;
  merchantRef: string;
  status: ShipmentStatus;
  statusLabel: string;
  courierStatus: string | null;
  codAmount: number;
  deliveryFee: number | null;
  weightKg: number | null;
  note: string | null;
  isActive: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  order?: { invoiceId: string; orderName: string; orderPhone: string; totalAmount: number; orderStatus: string; orderArea: string | null };
  events?: ShipmentEventJson[];
};

export type ShipmentRow = Omit<ShipmentJson, "courierLabel" | "statusLabel" | "trackingUrl" | "order" | "events"> & {
  courierName: string | null;
  storedTrackingUrl: string | null;
  orderPhone: string;
  invoiceId: string;
  orderName: string;
  totalAmount: number;
  orderStatus: string;
  orderArea: string | null;
};

export const SHIPMENT_COLUMNS = `s.id, s.order_id AS "orderId", s.courier, s.courier_name AS "courierName", s.consignment_id AS "consignmentId",
  s.tracking_code AS "trackingCode", s.tracking_url AS "storedTrackingUrl", s.merchant_ref AS "merchantRef", s.status,
  s.courier_status AS "courierStatus", s.cod_amount::float8 AS "codAmount", s.delivery_fee::float8 AS "deliveryFee",
  s.weight_kg::float8 AS "weightKg", s.note, s.is_active AS "isActive", iso(s.last_synced_at) AS "lastSyncedAt",
  s.last_error AS "lastError", iso(s.created_at) AS "createdAt", iso(s.updated_at) AS "updatedAt",
  o.order_phone AS "orderPhone", o.invoice_id AS "invoiceId", o.order_name AS "orderName",
  o.total_amount::float8 AS "totalAmount", o.order_status AS "orderStatus", o.order_area AS "orderArea"`;

export const SHIPMENT_FROM = "FROM shipments s JOIN orders o ON o.id = s.order_id";

export const refOf = (r: Pick<ShipmentRow, "consignmentId" | "trackingCode" | "merchantRef" | "orderPhone">): ShipmentRef => ({
  consignmentId: r.consignmentId,
  trackingCode: r.trackingCode,
  merchantRef: r.merchantRef,
  phone: r.orderPhone,
});

export function shipmentJson(r: ShipmentRow, withOrder = false): ShipmentJson {
  const { courierName, storedTrackingUrl, orderPhone, invoiceId, orderName, totalAmount, orderStatus, orderArea, ...rest } = r;
  return {
    ...rest,
    courierLabel: r.courier === "manual" ? courierName || COURIER_LABELS.manual : COURIER_LABELS[r.courier] ?? r.courier,
    statusLabel: SHIPMENT_STATUS_LABELS[r.status] ?? r.status,
    trackingUrl: storedTrackingUrl ?? provider(r.courier)?.trackingUrl(refOf(r)) ?? null,
    ...(withOrder ? { order: { invoiceId, orderName, orderPhone, totalAmount, orderStatus, orderArea } } : {}),
  };
}

export async function loadEvents(q: Queryable, shipmentIds: string[]): Promise<Map<string, ShipmentEventJson[]>> {
  const map = new Map<string, ShipmentEventJson[]>();
  if (shipmentIds.length === 0) return map;
  const rows = await q.query<ShipmentEventJson & { shipmentId: string }>(
    `SELECT shipment_id AS "shipmentId", id::int AS id, status, courier_status AS "courierStatus", message, source, iso(created_at) AS "createdAt"
       FROM shipment_events WHERE shipment_id = ANY($1::uuid[]) ORDER BY id`,
    [shipmentIds]
  );
  for (const { shipmentId, ...e } of rows) {
    map.set(shipmentId, [...(map.get(shipmentId) ?? []), { ...e, statusLabel: SHIPMENT_STATUS_LABELS[e.status] ?? e.status }]);
  }
  return map;
}

export async function loadShipment(q: Queryable, id: string, withEvents = true): Promise<ShipmentJson | null> {
  const row = (await q.query<ShipmentRow>(`SELECT ${SHIPMENT_COLUMNS} ${SHIPMENT_FROM} WHERE s.id = $1`, [id]))[0];
  if (!row) return null;
  const json = shipmentJson(row, true);
  if (withEvents) json.events = (await loadEvents(q, [id])).get(id) ?? [];
  return json;
}

/** The shipments of an order, newest first, with their events. */
export async function orderShipments(q: Queryable, orderId: string): Promise<ShipmentJson[]> {
  const rows = await q.query<ShipmentRow>(`SELECT ${SHIPMENT_COLUMNS} ${SHIPMENT_FROM} WHERE s.order_id = $1 ORDER BY s.created_at DESC`, [orderId]);
  const events = await loadEvents(q, rows.map((r) => r.id));
  return rows.map((r) => ({ ...shipmentJson(r), events: events.get(r.id) ?? [] }));
}

/**
 * The current shipment of each order (the live one, else the most recent), for order lists and details.
 * One query for any number of orders.
 */
export async function currentShipments(q: Queryable, orderIds: string[]): Promise<Map<string, ShipmentJson>> {
  const map = new Map<string, ShipmentJson>();
  if (orderIds.length === 0) return map;
  const rows = await q.query<ShipmentRow>(
    `SELECT DISTINCT ON (s.order_id) ${SHIPMENT_COLUMNS} ${SHIPMENT_FROM}
      WHERE s.order_id = ANY($1::uuid[]) ORDER BY s.order_id, s.is_active DESC, s.created_at DESC`,
    [orderIds]
  );
  for (const r of rows) map.set(r.orderId, shipmentJson(r));
  return map;
}
