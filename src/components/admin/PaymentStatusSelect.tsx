"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { updatePaymentStatusAction } from "@/lib/actions/orders";
import { PAYMENT_STATUSES, paymentStatusLabel, paymentStatusStyle } from "@/lib/order-status";
import { alertDialog, confirmDialog } from "@/lib/store/dialog";

/** Payment status pill that doubles as the picker, like OrderStatusSelect. */
export function PaymentStatusSelect({
  orderId,
  status,
  reference,
}: {
  orderId: string;
  status: string;
  /** Invoice number, shown in the confirmation. */
  reference?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  async function handleChange(next: string) {
    if (next === status) return;
    const ok = await confirmDialog({
      title: "Change payment status?",
      message: (
        <p>
          {reference ? <>Order <span className="font-medium text-black/80">#{reference}</span></> : "This order"} will be marked as{" "}
          <span className="font-medium text-black/80">{paymentStatusLabel(next)}</span>.
        </p>
      ),
      confirmLabel: `Mark as ${paymentStatusLabel(next)}`,
      tone: next === "refunded" || next === "failed" ? "danger" : "default",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await updatePaymentStatusAction(orderId, next);
      if (!result.ok) {
        await alertDialog({ title: "Couldn't update the payment status", message: result.error ?? "Failed to update.", tone: "danger" });
      }
      router.refresh();
    });
  }

  return (
    <div className="relative inline-flex">
      <select
        value={status}
        disabled={isPending}
        onChange={(e) => handleChange(e.target.value)}
        className={`appearance-none cursor-pointer whitespace-nowrap rounded-full py-0.5 pl-2.5 pr-6 text-xs font-medium ring-1 ring-inset focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-60 ${paymentStatusStyle(status)}`}
        aria-label="Update payment status"
      >
        {PAYMENT_STATUSES.map((s) => (
          <option key={s} value={s} className="bg-white text-black">
            {paymentStatusLabel(s)}
          </option>
        ))}
      </select>
      <ChevronDown size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-60" aria-hidden="true" />
    </div>
  );
}
