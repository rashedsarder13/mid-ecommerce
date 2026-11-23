"use client";

import { useRef, useState, useTransition } from "react";
import { ScanBarcode, Loader2 } from "lucide-react";
import { lookupSkuAction } from "@/lib/actions/operations";
import { StockAdjustDialog, type AdjustItem } from "@/components/admin/ops/StockAdjustDialog";

/**
 * Type or scan a SKU (USB/Bluetooth barcode scanners type the code and press Enter) to open the stock dialog for
 * it straight away: the fast way to receive a delivery or count a shelf.
 */
export function SkuScanner() {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [item, setItem] = useState<AdjustItem | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const sku = value.trim();
    if (!sku) return;
    startTransition(async () => {
      const result = await lookupSkuAction(sku);
      if (!result.ok) {
        setError(result.error);
        inputRef.current?.select();
        return;
      }
      const d = result.data;
      if (!d.isInventory) {
        setError(`${d.sku} is made to order; its stock is not tracked.`);
        return;
      }
      setItem({
        variantId: d.variantId,
        sku: d.sku,
        label: d.variantName ? `${d.productName} — ${d.variantName}` : d.productName,
        quantity: d.quantity,
        lowStockThreshold: d.lowStockThreshold,
        effectiveThreshold: d.effectiveThreshold,
      });
      setValue("");
    });
  }

  return (
    <>
      <form onSubmit={lookup} className="surface rounded-2xl p-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor="sku-scan" className="flex items-center gap-2 text-sm font-medium sm:w-44 shrink-0">
          <ScanBarcode size={18} className="text-brand" aria-hidden="true" /> Scan or type SKU
        </label>
        <div className="flex flex-1 gap-2">
          <input
            id="sku-scan"
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. MC01, then Enter"
            className="w-full rounded-xl border border-sand bg-white px-3 py-2 font-mono text-sm not-placeholder-shown:uppercase focus:outline-none focus:ring-2 focus:ring-brand"
          />
          <button type="submit" disabled={isPending || !value.trim()} className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50">
            {isPending ? <Loader2 size={16} className="animate-spin" /> : "Find"}
          </button>
        </div>
        {error && (
          <p className="text-sm text-red-600 sm:ml-2" role="alert">
            {error}
          </p>
        )}
      </form>
      {item && (
        <StockAdjustDialog
          items={[item]}
          onClose={() => {
            setItem(null);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
        />
      )}
    </>
  );
}
