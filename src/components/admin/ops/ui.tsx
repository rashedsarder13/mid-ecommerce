import type { LucideIcon } from "lucide-react";

/** Shared, stateless building blocks for the inventory, shipping and label screens (usable from server and client components). */

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "default",
  hint,
}: {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  tone?: "default" | "warn" | "danger" | "ok";
  hint?: string;
}) {
  const toneClass = { default: "text-brand", warn: "text-amber-600", danger: "text-red-600", ok: "text-teal-700" }[tone];
  return (
    <div className="surface rounded-2xl p-4 sm:p-5 flex flex-col gap-1.5">
      <Icon className={toneClass} size={20} aria-hidden="true" />
      <span className="text-xl sm:text-2xl font-display font-semibold">{value}</span>
      <span className="text-xs text-black/50">{label}</span>
      {hint && <span className="text-[11px] text-black/40">{hint}</span>}
    </div>
  );
}

const PILL = "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";

const STOCK_STYLES: Record<string, [string, string]> = {
  in_stock: ["In stock", "bg-teal-50 text-teal-800 ring-teal-200"],
  low_stock: ["Low stock", "bg-amber-50 text-amber-800 ring-amber-200"],
  out_of_stock: ["Out of stock", "bg-red-50 text-red-700 ring-red-200"],
  untracked: ["Not tracked", "bg-black/[0.03] text-black/50 ring-black/10"],
};

export function StockStatusBadge({ status }: { status: string }) {
  const [label, cls] = STOCK_STYLES[status] ?? [status, STOCK_STYLES.untracked[1]];
  return <span className={`${PILL} ${cls}`}>{label}</span>;
}

const SHIPMENT_STYLES: Record<string, string> = {
  pending: "bg-sky-50 text-sky-800 ring-sky-200",
  in_transit: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  on_hold: "bg-amber-50 text-amber-800 ring-amber-200",
  delivered: "bg-teal-50 text-teal-800 ring-teal-200",
  partial_delivered: "bg-teal-50 text-teal-800 ring-teal-200",
  returned: "bg-red-50 text-red-700 ring-red-200",
  cancelled: "bg-black/[0.04] text-black/50 ring-black/10",
  unknown: "bg-black/[0.04] text-black/50 ring-black/10",
};

export function ShipmentStatusBadge({ status, label }: { status: string; label: string }) {
  return <span className={`${PILL} ${SHIPMENT_STYLES[status] ?? SHIPMENT_STYLES.unknown}`}>{label}</span>;
}

export const inputClass = "w-full rounded-xl border border-sand bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand";
export const labelClass = "block text-xs font-medium text-black/60 mb-1";
export const primaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60 focus-ring";
export const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-sand bg-white px-4 py-2 text-sm font-medium hover:border-brand hover:text-brand disabled:opacity-50 focus-ring";

export { Modal } from "@/components/admin/ops/Modal";

export function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-sm font-medium text-red-600" role="alert">
      {children}
    </p>
  );
}
