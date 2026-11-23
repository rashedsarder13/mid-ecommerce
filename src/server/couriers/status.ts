// One shipment status vocabulary for every courier. Each courier has its own words ("in_review",
// "Pickup_Requested", "agent-hold", ...); `normalizeStatus` maps them onto the list below, which is what the
// shop stores in `shipments.status` and what drives automatic order status changes.
import type { CourierCode } from "@/server/couriers/types";

export const SHIPMENT_STATUSES = ["pending", "in_transit", "on_hold", "delivered", "partial_delivered", "returned", "cancelled", "unknown"] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

/** No further courier updates are expected. */
export const FINAL_SHIPMENT_STATUSES: readonly ShipmentStatus[] = ["delivered", "partial_delivered", "returned", "cancelled"];

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  pending: "Booked, awaiting pickup",
  in_transit: "In transit",
  on_hold: "On hold",
  delivered: "Delivered",
  partial_delivered: "Partially delivered",
  returned: "Returned to merchant",
  cancelled: "Cancelled",
  unknown: "Unknown",
};

export const isShipmentStatus = (v: unknown): v is ShipmentStatus => typeof v === "string" && (SHIPMENT_STATUSES as readonly string[]).includes(v);

const key = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .replace(/^order\./, "") // Pathao webhook events: "order.delivered"
    .replace(/[\s.-]+/g, "_");

const STEADFAST: Record<string, ShipmentStatus> = {
  in_review: "pending",
  pending: "in_transit",
  hold: "on_hold",
  delivered_approval_pending: "delivered",
  partial_delivered_approval_pending: "partial_delivered",
  cancelled_approval_pending: "on_hold",
  unknown_approval_pending: "unknown",
  delivered: "delivered",
  partial_delivered: "partial_delivered",
  // Steadfast marks a parcel "cancelled" when delivery failed and it goes back to the merchant.
  cancelled: "returned",
  unknown: "unknown",
};

const PATHAO: Record<string, ShipmentStatus> = {
  pending: "pending",
  created: "pending",
  pickup_requested: "pending",
  assigned_for_pickup: "pending",
  pickup_failed: "on_hold",
  pickup_cancelled: "cancelled",
  picked: "in_transit",
  at_the_sorting_hub: "in_transit",
  in_transit: "in_transit",
  received_at_last_mile_hub: "in_transit",
  assigned_for_delivery: "in_transit",
  delivered: "delivered",
  partial_delivery: "partial_delivered",
  partial_delivered: "partial_delivered",
  payment_invoice: "delivered",
  paid: "delivered",
  exchange: "delivered",
  exchanged: "delivered",
  return: "returned",
  returned: "returned",
  paid_return: "returned",
  delivery_failed: "on_hold",
  on_hold: "on_hold",
};

const REDX: Record<string, ShipmentStatus> = {
  pickup_pending: "pending",
  pickup_processing: "pending",
  ready_for_delivery: "in_transit",
  delivery_in_progress: "in_transit",
  agent_area_change: "in_transit",
  in_transit: "in_transit",
  agent_returning: "in_transit",
  delivered: "delivered",
  partial_delivered: "partial_delivered",
  agent_hold: "on_hold",
  hold: "on_hold",
  returned: "returned",
  cancelled: "cancelled",
  rejected: "cancelled",
};

const TABLES: Partial<Record<CourierCode, Record<string, ShipmentStatus>>> = { steadfast: STEADFAST, pathao: PATHAO, redx: REDX };

/** Keyword fallback for wording a table does not list yet. */
function guess(k: string): ShipmentStatus {
  if (k.includes("partial")) return "partial_delivered";
  if (k.includes("cancel")) return "cancelled";
  if (k.includes("returned") || k === "return" || k.endsWith("_return")) return "returned";
  if (k.includes("hold") || k.includes("fail")) return "on_hold";
  if (k.includes("delivered")) return "delivered";
  if (["transit", "picked", "hub", "progress", "assigned_for_delivery", "ready", "returning"].some((w) => k.includes(w))) return "in_transit";
  if (["pending", "review", "pickup", "created", "booked"].some((w) => k.includes(w))) return "pending";
  return "unknown";
}

/** Maps a courier's own status (or webhook event name) onto the shop's shipment status. */
export function normalizeStatus(courier: CourierCode, raw: string | null | undefined): ShipmentStatus {
  if (!raw) return "unknown";
  const k = key(raw);
  return TABLES[courier]?.[k] ?? guess(k);
}
