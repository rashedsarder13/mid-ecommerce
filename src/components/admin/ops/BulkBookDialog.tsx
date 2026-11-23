"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Truck, XCircle } from "lucide-react";
import type { CourierInfo } from "@/lib/ops-repository";
import { bulkBookAction, type BulkResult } from "@/lib/actions/operations";
import { ErrorText, inputClass, labelClass, Modal, primaryButton, secondaryButton } from "@/components/admin/ops/ui";

/** Books several orders with one courier; each order's cash to collect is its own total (0 when already paid). */
export function BulkBookDialog({
  orders,
  couriers,
  onClose,
}: {
  orders: { id: string; reference: string }[];
  couriers: CourierInfo[];
  onClose: () => void;
}) {
  const router = useRouter();
  // RedX needs a delivery area per parcel, so it is booked one order at a time.
  const usable = couriers.filter((c) => c.configured && c.code !== "redx");
  const [courier, setCourier] = useState(usable.find((c) => c.code !== "manual")?.code ?? usable[0]?.code ?? "");
  const [weight, setWeight] = useState("0.5");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const refOf = (id: string) => orders.find((o) => o.id === id)?.reference ?? id;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const weightKg = Number(weight);
    if (!Number.isFinite(weightKg) || weightKg < 0.1) return setError("Weight must be at least 0.1 kg.");
    startTransition(async () => {
      const r = await bulkBookAction(
        orders.map((o) => o.id),
        { courier, weightKg }
      );
      if (!r.ok) return setError(r.error);
      setResult(r.data);
      router.refresh();
    });
  }

  return (
    <Modal title={`Book ${orders.length} ${orders.length === 1 ? "order" : "orders"} with a courier`} onClose={onClose} busy={isPending} width="30rem">
      {result ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            <strong>{result.booked}</strong> booked{result.failed ? `, ${result.failed} not booked` : ""}.
          </p>
          <ul className="flex max-h-[45vh] flex-col divide-y divide-sand overflow-y-auto rounded-xl border border-sand text-sm">
            {result.results.map((r) => (
              <li key={r.orderId} className="flex items-start gap-2 px-3 py-2">
                {r.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-teal-700" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-red-600" />}
                <span>
                  <span className="font-medium">#{refOf(r.orderId)}</span>
                  {r.error && <span className="block text-xs text-red-700">{r.error}</span>}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={onClose} className={`${primaryButton} self-end`}>
            Done
          </button>
        </div>
      ) : usable.length === 0 ? (
        <p className="text-sm text-black/60">No courier is set up for bulk booking yet. Add Steadfast or Pathao API keys to the environment.</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bulk-courier" className={labelClass}>
                Courier
              </label>
              <select id="bulk-courier" value={courier} onChange={(e) => setCourier(e.target.value as typeof courier)} className={inputClass}>
                {usable.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bulk-weight" className={labelClass}>
                Weight per parcel (kg)
              </label>
              <input id="bulk-weight" type="number" min="0.1" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className={inputClass} />
            </div>
          </div>
          <p className="text-xs text-black/55">
            Each parcel collects its order total (nothing for orders already paid) and carries the customer&apos;s delivery note. Cancelled, delivered and already-booked
            orders are skipped with a reason.
          </p>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={isPending} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" disabled={isPending} className={primaryButton}>
              {isPending ? <Loader2 size={16} className="animate-spin" /> : <Truck size={16} />} Book {orders.length}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
