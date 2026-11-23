"use client";

import Link from "next/link";
import { useState } from "react";
import { Boxes, History, Tag } from "lucide-react";
import type { InventoryItem } from "@/lib/ops-repository";
import { formatBdt } from "@/lib/currency";
import { ProductThumb } from "@/components/ui/ProductThumb";
import { StockStatusBadge } from "@/components/admin/ops/ui";
import { StockAdjustDialog, type AdjustItem } from "@/components/admin/ops/StockAdjustDialog";

const toAdjust = (i: InventoryItem): AdjustItem => ({
  variantId: i.variantId,
  sku: i.sku,
  label: i.variantName ? `${i.productName} — ${i.variantName}` : i.productName,
  quantity: i.quantity,
  lowStockThreshold: i.lowStockThreshold,
  effectiveThreshold: i.effectiveThreshold,
});

/** Stock per SKU with multi-select for bulk adjustments and label printing. */
export function InventoryTable({ items, startIndex = 0 }: { items: InventoryItem[]; startIndex?: number }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adjusting, setAdjusting] = useState<AdjustItem[] | null>(null);

  const chosen = items.filter((i) => selected.has(i.variantId));
  const trackedChosen = chosen.filter((i) => i.isInventory);
  const allSelected = items.length > 0 && chosen.length === items.length;
  const labelsHref = `/admin/labels?skus=${encodeURIComponent(chosen.map((i) => i.sku).join(","))}`;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="surface rounded-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand px-4 py-2.5 text-sm">
        <span className="text-black/60" aria-live="polite">
          {chosen.length > 0 ? `${chosen.length} selected` : "Select SKUs to adjust them together or print their labels."}
        </span>
        <div className="flex items-center gap-2">
          {chosen.length > 0 && (
            <button type="button" onClick={() => setSelected(new Set())} className="rounded-full px-3 py-1.5 text-xs font-medium text-black/60 hover:bg-cream">
              Clear
            </button>
          )}
          <Link
            href={chosen.length ? labelsHref : "/admin/labels"}
            className={`inline-flex items-center gap-1.5 rounded-full border border-sand bg-white px-3.5 py-1.5 text-xs font-medium hover:border-brand hover:text-brand ${chosen.length ? "" : "opacity-60"}`}
          >
            <Tag size={14} /> Print labels{chosen.length ? ` (${chosen.length})` : ""}
          </Link>
          <button
            type="button"
            disabled={trackedChosen.length === 0}
            onClick={() => setAdjusting(trackedChosen.map(toAdjust))}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
          >
            <Boxes size={14} /> Adjust stock{trackedChosen.length ? ` (${trackedChosen.length})` : ""}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
              <th className="py-3 pl-4 pr-1 w-8">
                <input
                  type="checkbox"
                  aria-label="Select all on this page"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = chosen.length > 0 && !allSelected;
                  }}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((i) => i.variantId)))}
                  className="size-4 accent-[var(--color-brand)]"
                />
              </th>
              <th className="py-3 px-2 w-10">#</th>
              <th className="py-3 px-3">Product</th>
              <th className="py-3 px-3">SKU</th>
              <th className="py-3 px-3 text-right">Price</th>
              <th className="py-3 px-3 text-right">Stock</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, idx) => (
              <tr key={i.variantId} className={`border-b border-sand/60 last:border-b-0 ${selected.has(i.variantId) ? "bg-brand/5" : "hover:bg-cream/50"}`}>
                <td className="py-2.5 pl-4 pr-1">
                  <input
                    type="checkbox"
                    aria-label={`Select ${i.sku}`}
                    checked={selected.has(i.variantId)}
                    onChange={() => toggle(i.variantId)}
                    className="size-4 accent-[var(--color-brand)]"
                  />
                </td>
                <td className="py-2.5 px-2 text-black/50">{startIndex + idx + 1}</td>
                <td className="py-2.5 px-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ProductThumb src={i.image} size="sm" alt={i.productName} />
                    <div className="min-w-0">
                      <Link href={`/admin/products/${i.productId}/view`} className="line-clamp-1 font-medium hover:text-brand">
                        {i.productName}
                      </Link>
                      <span className="block text-xs text-black/50">
                        {i.variantName || "Single variant"}
                        {i.categoryName ? ` · ${i.categoryName}` : ""}
                        {!i.productActive && <span className="ml-1 text-amber-700">· hidden</span>}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3 font-mono text-xs">{i.sku}</td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">{formatBdt(i.salePrice)}</td>
                <td className="py-2.5 px-3 text-right">
                  {i.isInventory ? (
                    <span className="font-semibold tabular-nums">{i.quantity}</span>
                  ) : (
                    <span className="text-black/30">—</span>
                  )}
                  {i.isInventory && <span className="block text-[11px] text-black/40">alert ≤ {i.effectiveThreshold}</span>}
                </td>
                <td className="py-2.5 px-3">
                  <StockStatusBadge status={i.status} />
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center justify-end gap-1">
                    {i.isInventory && (
                      <button
                        type="button"
                        onClick={() => setAdjusting([toAdjust(i)])}
                        className="rounded-full px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/10"
                      >
                        Adjust
                      </button>
                    )}
                    <Link
                      href={`/admin/inventory/movements?sku=${encodeURIComponent(i.sku)}`}
                      title="Stock history"
                      aria-label={`Stock history of ${i.sku}`}
                      className="rounded-full p-1.5 text-black/50 hover:bg-cream hover:text-brand"
                    >
                      <History size={15} />
                    </Link>
                    <Link
                      href={`/admin/labels?skus=${encodeURIComponent(i.sku)}`}
                      title="Print labels"
                      aria-label={`Print labels for ${i.sku}`}
                      className="rounded-full p-1.5 text-black/50 hover:bg-cream hover:text-brand"
                    >
                      <Tag size={15} />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adjusting && (
        <StockAdjustDialog
          items={adjusting}
          onClose={() => {
            setAdjusting(null);
            setSelected(new Set());
          }}
        />
      )}
    </div>
  );
}
