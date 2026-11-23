"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Equal } from "lucide-react";
import { adjustStockAction, setThresholdAction, type AdjustLine } from "@/lib/actions/operations";
import { MANUAL_STOCK_REASONS, STOCK_REASON_LABELS } from "@/server/inventory/stock-context";
import { ErrorText, inputClass, labelClass, Modal, primaryButton, secondaryButton } from "@/components/admin/ops/ui";

export type AdjustItem = {
  variantId: string;
  sku: string;
  label: string;
  quantity: number;
  lowStockThreshold?: number | null;
  effectiveThreshold?: number;
};

type Mode = AdjustLine["mode"];

const MODES: { value: Mode; label: string; icon: typeof Plus }[] = [
  { value: "add", label: "Add", icon: Plus },
  { value: "remove", label: "Remove", icon: Minus },
  { value: "set", label: "Set to", icon: Equal },
];

/** Adjust stock for one or more SKUs with a reason; a single SKU can also get its own low-stock threshold. */
export function StockAdjustDialog({
  items,
  onClose,
  defaultMode = "add",
  defaultReason = "restock",
}: {
  items: AdjustItem[];
  onClose: () => void;
  defaultMode?: Mode;
  defaultReason?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [reason, setReason] = useState(defaultReason);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [values, setValues] = useState<string[]>(() => items.map((i) => (defaultMode === "set" ? String(i.quantity) : "1")));
  const single = items.length === 1 ? items[0] : null;
  const [threshold, setThreshold] = useState(single?.lowStockThreshold == null ? "" : String(single.lowStockThreshold));

  function preview(i: number): number | null {
    const n = Number(values[i]);
    if (values[i].trim() === "" || !Number.isInteger(n) || n < 0) return null;
    const q = items[i].quantity;
    return mode === "set" ? n : mode === "add" ? q + n : q - n;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const lines: AdjustLine[] = [];
    for (let i = 0; i < items.length; i++) {
      const n = Number(values[i]);
      if (values[i].trim() === "" || !Number.isInteger(n) || n < 0) return setError(`${items[i].sku}: enter a whole number.`);
      if (mode !== "set" && n === 0) continue;
      if (mode === "set" && n === items[i].quantity) continue;
      if ((preview(i) ?? 0) < 0) return setError(`${items[i].sku}: only ${items[i].quantity} in stock.`);
      lines.push({ sku: items[i].sku, mode, quantity: n });
    }
    const thresholdChanged = single && threshold !== (single.lowStockThreshold == null ? "" : String(single.lowStockThreshold));
    const t = threshold.trim() === "" ? null : Number(threshold);
    if (thresholdChanged && t !== null && (!Number.isInteger(t) || t < 0)) return setError("Low-stock alert must be a whole number, or empty.");
    if (lines.length === 0 && !thresholdChanged) return onClose();

    startTransition(async () => {
      if (lines.length > 0) {
        const result = await adjustStockAction({ items: lines, reason, note: note.trim() || undefined, reference: reference.trim() || undefined });
        if (!result.ok) return setError(result.error);
      }
      if (single && thresholdChanged) {
        const result = await setThresholdAction(single.variantId, t);
        if (!result.ok) return setError(result.error);
      }
      onClose();
      router.refresh();
    });
  }

  return (
    <Modal
      title={single ? "Adjust stock" : `Adjust stock · ${items.length} SKUs`}
      subtitle={single ? `${single.label} · SKU ${single.sku}` : undefined}
      onClose={onClose}
      busy={isPending}
      width="32rem"
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-cream p-1" role="radiogroup" aria-label="Adjustment type">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={mode === m.value}
              onClick={() => {
                setMode(m.value);
                setValues(items.map((i) => (m.value === "set" ? String(i.quantity) : "1")));
                if (m.value === "add" && reason !== "restock" && reason !== "customer_return") setReason("restock");
                if (m.value === "remove" && (reason === "restock" || reason === "customer_return")) setReason("damaged");
                if (m.value === "set") setReason("stock_count");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                mode === m.value ? "bg-white text-brand shadow-sm" : "text-black/60 hover:text-black"
              }`}
            >
              <m.icon size={14} aria-hidden="true" /> {m.label}
            </button>
          ))}
        </div>

        <div className="flex max-h-[40vh] flex-col divide-y divide-sand overflow-y-auto rounded-xl border border-sand">
          {items.map((item, i) => {
            const next = preview(i);
            return (
              <label key={item.variantId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-sm font-medium line-clamp-1">{item.label}</span>
                  <span className="block font-mono text-xs text-black/50">
                    {item.sku} · now {item.quantity}
                    {next !== null && next !== item.quantity && (
                      <span className={next < 0 ? "text-red-600" : "text-brand"}> → {next}</span>
                    )}
                  </span>
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={values[i]}
                  onChange={(e) => setValues((vs) => vs.map((v, j) => (j === i ? e.target.value : v)))}
                  className="w-24 shrink-0 rounded-lg border border-sand px-3 py-2 text-right text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  aria-label={`Quantity for ${item.sku}`}
                />
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="adj-reason" className={labelClass}>
              Reason
            </label>
            <select id="adj-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
              {MANUAL_STOCK_REASONS.map((r) => (
                <option key={r} value={r}>
                  {STOCK_REASON_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adj-ref" className={labelClass}>
              Reference <span className="font-normal text-black/40">(optional)</span>
            </label>
            <input id="adj-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} placeholder="e.g. supplier invoice" className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="adj-note" className={labelClass}>
            Note <span className="font-normal text-black/40">(optional)</span>
          </label>
          <input id="adj-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={inputClass} />
        </div>
        {single && (
          <div>
            <label htmlFor="adj-threshold" className={labelClass}>
              Low-stock alert at <span className="font-normal text-black/40">(empty = use the store default)</span>
            </label>
            <input id="adj-threshold" type="number" min="0" step="1" value={threshold} onChange={(e) => setThreshold(e.target.value)} className={`${inputClass} sm:w-40`} />
          </div>
        )}

        {error && <ErrorText>{error}</ErrorText>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={isPending} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={primaryButton}>
            {isPending ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
