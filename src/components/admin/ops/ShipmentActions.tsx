"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Wallet } from "lucide-react";
import { courierBalanceAction, syncAllShipmentsAction } from "@/lib/actions/operations";
import { formatBdt } from "@/lib/currency";
import { secondaryButton } from "@/components/admin/ops/ui";

/** Asks the couriers about every unfinished shipment (webhooks normally do this on their own). */
export function SyncAllButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {message && (
        <span className="text-xs text-black/60" role="status">
          {message}
        </span>
      )}
      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const r = await syncAllShipmentsAction();
            setMessage(r.ok ? (r.message ?? "Done.") : r.error);
            router.refresh();
          })
        }
        className={secondaryButton}
      >
        {isPending ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh all statuses
      </button>
    </div>
  );
}

export function BalanceButton({ courier }: { courier: string }) {
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState<string | null>(null);
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const r = await courierBalanceAction(courier);
          setText(r.ok ? formatBdt(r.data.balance) : r.error);
        })
      }
      className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline disabled:opacity-60"
    >
      {isPending ? <Loader2 size={12} className="animate-spin" /> : <Wallet size={12} />} {text ?? "Check balance"}
    </button>
  );
}
