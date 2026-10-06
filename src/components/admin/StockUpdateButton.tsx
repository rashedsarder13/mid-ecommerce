"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Boxes, X } from "lucide-react";
import { Product } from "@/lib/types";
import { updateProductStockAction } from "@/lib/actions/products";

type Row = { sku: string; label: string; stock: number };

function stockRows(product: Product): Row[] {
  if (product.variants.length) return product.variants.map((v) => ({ sku: v.sku, label: v.name, stock: v.stock }));
  return [{ sku: product.defaultVariantSku ?? "", label: product.name, stock: product.stock }];
}

/** Opens a small pop-up that only updates stock (per variant for products with options). */
export function StockUpdateButton({ product, variant = "link" }: { product: Product; variant?: "link" | "button" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={
          variant === "button"
            ? "inline-flex items-center gap-1.5 rounded-full border border-sand bg-white px-4 py-2 text-sm font-medium hover:border-brand hover:text-brand"
            : "inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
        }
      >
        <Boxes size={variant === "button" ? 16 : 13} /> {variant === "button" ? "Update Stock" : "Stock"}
      </button>
      {open && <StockDialog product={product} onClose={() => setOpen(false)} />}
    </>
  );
}

export function StockDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const rows = stockRows(product);
  const [values, setValues] = useState<string[]>(() => rows.map((r) => String(r.stock)));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.querySelector<HTMLInputElement>("input")?.select();
  }, []);

  function close() {
    if (isPending) return;
    ref.current?.close();
    onClose();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const stocks: Record<string, number> = {};
    for (let i = 0; i < rows.length; i++) {
      const n = Number(values[i]);
      if (values[i].trim() === "" || !Number.isInteger(n) || n < 0) {
        setError(`${rows[i].label}: stock must be a whole number, 0 or more.`);
        return;
      }
      if (n !== rows[i].stock) stocks[rows[i].sku] = n;
    }
    if (Object.keys(stocks).length === 0) {
      close();
      return;
    }
    startTransition(async () => {
      const result = await updateProductStockAction(product.id, stocks);
      if (!result.ok) {
        setError(result.error ?? "Failed to update stock.");
        return;
      }
      ref.current?.close();
      onClose();
      router.refresh();
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`stock-${product.id}`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px] app-dialog"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={`stock-${product.id}`} className="font-display text-lg font-semibold">
              Update Stock
            </h2>
            <p className="text-sm text-black/60 line-clamp-2">{product.name}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="-mr-1 rounded-full p-2 hover:bg-sand focus-ring">
            <X size={18} />
          </button>
        </div>

        <div className="flex max-h-[55vh] flex-col divide-y divide-sand overflow-y-auto rounded-xl border border-sand">
          {rows.map((row, i) => (
            <label key={row.sku || i} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm font-medium line-clamp-1">{product.variants.length ? row.label : "Stock"}</span>
                <span className="block font-mono text-xs text-black/50">
                  {row.sku ? `SKU ${row.sku}` : "No SKU"} · now {row.stock}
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
                aria-label={`New stock for ${row.label}`}
              />
            </label>
          ))}
        </div>

        {error && (
          <p className="text-sm font-medium text-red-600" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={close}
            disabled={isPending}
            className="rounded-full border border-sand px-5 py-2.5 text-sm font-medium hover:bg-sand disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {isPending ? "Saving..." : "Save Stock"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
