import Link from "next/link";
import type { OrderStatusSummary } from "@/lib/repository";
import type { OrderStatus } from "@/lib/types";
import { ORDER_STATUSES, orderStatusAccent, orderStatusLabel } from "@/lib/order-status";

type Props = {
  summary: OrderStatusSummary;
  /** Link for a status card; null = the Total card. */
  hrefFor: (status: OrderStatus | null) => string;
  /** Caption under the Total count, e.g. "last 30 days" or "all time". */
  totalCaption: string;
  /** Highlights the card for the currently applied filter (undefined = Total). Omit `highlight` entirely to highlight nothing. */
  active?: OrderStatus | null;
  highlight?: boolean;
  /** Single-row layout: tall Total and Completed tiles framing a 4×2 grid of the other statuses. */
  compact?: boolean;
};

/** Total + per-status order counts; each tile links to the order list filtered by that status. */
export function OrderStatusCards({ summary, hrefFor, totalCaption, active, highlight, compact }: Props) {
  const activeKey = active ?? null;
  const tile = (accent: string, key: OrderStatus | null, layout: string, extra = "") => {
    const isActive = !!highlight && activeKey === key;
    return {
      className: `rounded-xl border border-sand border-l-4 ${accent} ${isActive ? "bg-cream ring-2 ring-brand/30" : "bg-cream/40"} hover:bg-cream transition-colors ${layout}${extra ? ` ${extra}` : ""}`,
      "aria-current": isActive ? ("page" as const) : undefined,
    };
  };
  const pctOf = (count: number) => (summary.total > 0 ? Math.round((count / summary.total) * 100) : 0);

  if (compact) {
    const tall = "p-3 flex flex-col gap-1 justify-center";
    const middle = ORDER_STATUSES.filter((s) => s !== "completed");
    const completed = summary.statuses.completed;
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        <Link
          href={hrefFor(null)}
          {...tile("border-l-brand", null, tall, "col-span-2 sm:col-span-4 lg:col-span-1 lg:col-start-1 lg:row-start-1 lg:row-span-2")}
        >
          <span className="text-xs font-medium uppercase tracking-wide text-black/50">Total</span>
          <span className="text-2xl font-display font-semibold">{summary.total}</span>
          <span className="text-xs text-black/60">{totalCaption}</span>
        </Link>
        {middle.map((status) => {
          const count = summary.statuses[status];
          return (
            <Link
              key={status}
              href={hrefFor(status)}
              {...tile(orderStatusAccent(status), status, "px-3 py-2 flex flex-row items-center justify-between gap-2")}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-xs font-medium uppercase tracking-wide text-black/50">{orderStatusLabel(status)}</span>
                <span className="text-[11px] text-black/50">{pctOf(count)}%</span>
              </span>
              <span className="text-xl font-display font-semibold">{count}</span>
            </Link>
          );
        })}
        <Link
          href={hrefFor("completed")}
          {...tile(orderStatusAccent("completed"), "completed", tall, "col-span-2 sm:col-span-4 lg:col-span-1 lg:col-start-6 lg:row-start-1 lg:row-span-2")}
        >
          <span className="text-xs font-medium uppercase tracking-wide text-black/50">{orderStatusLabel("completed")}</span>
          <span className="text-2xl font-display font-semibold">{completed}</span>
          <span className="text-xs text-black/60">{pctOf(completed)}% of orders</span>
        </Link>
      </div>
    );
  }

  const base = "p-4 flex flex-col gap-1";
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      <Link href={hrefFor(null)} {...tile("border-l-brand", null, base)}>
        <span className="text-xs font-medium uppercase tracking-wide text-black/50">Total</span>
        <span className="text-2xl font-display font-semibold">{summary.total}</span>
        <span className="text-xs text-black/60">{totalCaption}</span>
      </Link>
      {ORDER_STATUSES.map((status) => {
        const count = summary.statuses[status];
        return (
          <Link key={status} href={hrefFor(status)} {...tile(orderStatusAccent(status), status, base)}>
            <span className="text-xs font-medium uppercase tracking-wide text-black/50">{orderStatusLabel(status)}</span>
            <span className="text-2xl font-display font-semibold">{count}</span>
            <span className="text-xs text-black/60">{pctOf(count)}% of orders</span>
          </Link>
        );
      })}
    </div>
  );
}
