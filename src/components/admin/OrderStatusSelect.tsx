"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { OrderStatus } from "@/lib/types";
import { updateOrderStatusAction } from "@/lib/actions/orders";
import { ORDER_STATUSES, orderStatusLabel, orderStatusStyle } from "@/lib/order-status";
import { alertDialog, confirmDialog } from "@/lib/store/dialog";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";

/** Status pill that doubles as the picker: coloured like the status label, click to change it. */
export function OrderStatusSelect({
  orderId,
  status,
  reference,
}: {
  orderId: string;
  status: OrderStatus;
  /** Invoice number, shown in the confirmation. */
  reference?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const style = orderStatusStyle(status);

  async function handleChange(next: OrderStatus) {
    if (next === status) return;
    // The select is controlled by the saved status, so cancelling leaves it unchanged.
    const ok = await confirmDialog({
      title: "Change order status?",
      message: (
        <div className="flex flex-col gap-3">
          <p>{reference ? <>Order <span className="font-medium text-black/80">#{reference}</span> will be updated.</> : "This order will be updated."}</p>
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={status} />
            <ArrowRight size={14} className="text-black/40" aria-label="to" />
            <OrderStatusBadge status={next} />
          </div>
        </div>
      ),
      confirmLabel: `Mark as ${orderStatusLabel(next)}`,
      tone: next === "cancelled" || next === "returned" ? "danger" : "default",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await updateOrderStatusAction(orderId, next);
      if (!result.ok) {
        await alertDialog({ title: "Couldn't update the status", message: result.error ?? "Failed to update status.", tone: "danger" });
      }
      router.refresh();
    });
  }

  return (
    <div className="relative inline-flex">
      <span className={`pointer-events-none absolute left-2.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full ${style.dot}`} aria-hidden="true" />
      <select
        value={status}
        disabled={isPending}
        onChange={(e) => handleChange(e.target.value as OrderStatus)}
        className={`appearance-none cursor-pointer rounded-full py-1 pl-6 pr-7 text-xs font-medium ring-1 ring-inset focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-60 ${style.pill}`}
        aria-label="Update order status"
      >
        {ORDER_STATUSES.map((s) => (
          <option key={s} value={s} className="bg-white text-black">
            {orderStatusLabel(s)}
          </option>
        ))}
      </select>
      <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60" aria-hidden="true" />
    </div>
  );
}
