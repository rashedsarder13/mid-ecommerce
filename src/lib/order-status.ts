import { OrderStatus } from "@/lib/types";

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "on_hold",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
  "completed",
];

/** Pill colours per status: bg + text + ring (and the dot shown before the label). */
const STATUS_STYLES: Record<OrderStatus, { pill: string; dot: string }> = {
  pending: { pill: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  on_hold: { pill: "bg-orange-50 text-orange-800 ring-orange-200", dot: "bg-orange-500" },
  confirmed: { pill: "bg-sky-50 text-sky-800 ring-sky-200", dot: "bg-sky-500" },
  processing: { pill: "bg-indigo-50 text-indigo-800 ring-indigo-200", dot: "bg-indigo-500" },
  shipped: { pill: "bg-violet-50 text-violet-800 ring-violet-200", dot: "bg-violet-500" },
  delivered: { pill: "bg-teal-50 text-teal-800 ring-teal-200", dot: "bg-teal-500" },
  completed: { pill: "bg-green-50 text-green-800 ring-green-200", dot: "bg-green-600" },
  cancelled: { pill: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500" },
  returned: { pill: "bg-slate-100 text-slate-700 ring-slate-300", dot: "bg-slate-500" },
};

/** Left-border accent for dashboard status cards; same hues as the status badges. */
const STATUS_CARD_ACCENT: Record<OrderStatus, string> = {
  pending: "border-l-amber-500",
  on_hold: "border-l-orange-500",
  confirmed: "border-l-sky-500",
  processing: "border-l-indigo-500",
  shipped: "border-l-violet-500",
  delivered: "border-l-teal-500",
  completed: "border-l-green-600",
  cancelled: "border-l-red-500",
  returned: "border-l-slate-500",
};

export function orderStatusAccent(status: OrderStatus): string {
  return STATUS_CARD_ACCENT[status];
}

/** Unknown backend values fall back to "pending", matching the order mapper. */
export function toOrderStatus(value: string): OrderStatus {
  return ORDER_STATUSES.includes(value as OrderStatus) ? (value as OrderStatus) : "pending";
}

export function orderStatusLabel(status: OrderStatus): string {
  const text = status.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function orderStatusStyle(status: OrderStatus) {
  return STATUS_STYLES[status];
}

/** Payment statuses the orders API uses (the `payment_status` check in db/migrations/0001_init.sql). */
export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded", "partially_refunded"] as const;

const PAYMENT_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  paid: "bg-green-50 text-green-800 ring-green-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  refunded: "bg-slate-100 text-slate-700 ring-slate-300",
  partially_refunded: "bg-slate-100 text-slate-700 ring-slate-300",
};

export const paymentStatusLabel = (status: string) => orderStatusLabel(status as OrderStatus);
export const paymentStatusStyle = (status: string) => PAYMENT_STYLES[status] ?? PAYMENT_STYLES.pending;
