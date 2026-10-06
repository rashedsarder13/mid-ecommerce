// Order / payment status vocabulary shared by the orders, customers and reports modules.
// The lists match the CHECK constraints in db/migrations/0001_init.sql and `src/lib/order-status.ts`.

export const ORDER_STATUSES = [
  "pending",
  "on_hold",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
  "completed",
] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded", "partially_refunded"] as const;
export type PaymentStatusValue = (typeof PAYMENT_STATUSES)[number];

/** In progress: still to be delivered. */
export const RUNNING_STATUSES: readonly OrderStatusValue[] = ["pending", "on_hold", "confirmed", "processing", "shipped"];
/** Fulfilled: counts as revenue for a customer. */
export const DELIVERED_STATUSES: readonly OrderStatusValue[] = ["delivered", "completed"];
/** Void: excluded from revenue and its stock is put back. */
export const VOID_STATUSES: readonly OrderStatusValue[] = ["cancelled", "returned"];

export const isOrderStatus = (v: unknown): v is OrderStatusValue =>
  typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);

export const isPaymentStatus = (v: unknown): v is PaymentStatusValue =>
  typeof v === "string" && (PAYMENT_STATUSES as readonly string[]).includes(v);

export const isVoidStatus = (v: string): boolean => (VOID_STATUSES as readonly string[]).includes(v);

/**
 * SQL list literal for a fixed status set, e.g. `('cancelled','returned')`. Only ever built from the
 * constants above (never from request input), so interpolating it into SQL text is safe.
 */
export function sqlStatusList(statuses: readonly OrderStatusValue[]): string {
  return `(${statuses.map((s) => `'${s}'`).join(", ")})`;
}

/** `{ all 9 statuses: 0 }`, ready to be filled from a GROUP BY. */
export function emptyStatusCounts(): Record<OrderStatusValue, number> {
  return Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<OrderStatusValue, number>;
}
