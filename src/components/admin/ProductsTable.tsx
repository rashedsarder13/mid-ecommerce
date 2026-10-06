"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Product } from "@/lib/types";
import { formatBdt } from "@/lib/currency";
import { ProductThumb as Thumb } from "@/components/ui/ProductThumb";
import { ProductActionsMenu } from "@/components/admin/ProductActionsMenu";

const COLUMNS = 8;

const InactiveBadge = () => (
  <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-300">
    Inactive
  </span>
);

/**
 * Product list with a thumbnail column; products with variants expand (accordion) to list them underneath.
 * `startIndex`: rows before this page, so serial numbers continue across pages.
 */
export function ProductsTable({
  products,
  categoryNames,
  startIndex = 0,
}: {
  products: Product[];
  categoryNames: Record<string, string>;
  startIndex?: number;
}) {
  const listQuery = useSearchParams().toString();
  const backParam = listQuery ? `?back=${encodeURIComponent(listQuery)}` : "";
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="surface rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
              <th className="py-3 pl-4 pr-2 w-12">#</th>
              <th className="py-3 px-2 w-[4.5rem]">Image</th>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4 text-center">Variants</th>
              <th className="py-3 px-4">Price</th>
              <th className="py-3 px-4">Stock</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          {products.map((p, index) => {
            const hasVariants = p.variants.length > 0;
            const open = openIds.has(p.id);
            const stock = hasVariants ? p.variants.reduce((sum, v) => sum + v.stock, 0) : p.stock;
            const panelId = `variants-${p.id}`;

            return (
              <tbody key={p.id} className="border-b border-sand/60 last:border-b-0">
                <tr
                  className={hasVariants ? "cursor-pointer hover:bg-cream/50" : ""}
                  onClick={hasVariants ? () => toggle(p.id) : undefined}
                >
                  <td className="py-3 pl-4 pr-2 text-black/50">{startIndex + index + 1}</td>
                  <td className="py-3 px-2">
                    <Thumb src={p.images[0]} size="md" />
                  </td>
                  <td className="py-3 px-4">
                    {hasVariants ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(p.id);
                        }}
                        aria-expanded={open}
                        aria-controls={panelId}
                        className="flex items-center gap-2 text-left font-medium focus-ring rounded"
                      >
                        <ChevronRight
                          size={16}
                          className={`shrink-0 text-black/50 transition-transform duration-200 ${open ? "rotate-90" : ""}`}
                        />
                        <span>{p.name}</span>
                        {p.isActive === false && <InactiveBadge />}
                      </button>
                    ) : (
                      <>
                        <span className="font-medium">{p.name}</span>
                        {p.isActive === false && <InactiveBadge />}
                        {p.defaultVariantSku && <span className="block font-mono text-xs text-black/50">SKU {p.defaultVariantSku}</span>}
                      </>
                    )}
                  </td>
                  <td className="py-3 px-4">{categoryNames[p.categoryId] ?? "—"}</td>
                  <td className="py-3 px-4 text-center">
                    {hasVariants ? (
                      <span className="inline-flex whitespace-nowrap rounded-full bg-cream px-2.5 py-1 text-xs font-medium text-black/70 ring-1 ring-inset ring-sand">
                        {p.variants.length} {p.variants.length === 1 ? "variant" : "variants"}
                      </span>
                    ) : (
                      <span className="text-black/30">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {formatBdt(p.price)}
                    {p.compareAtPrice && (
                      <span className="ml-1.5 text-xs text-black/40 line-through">{formatBdt(p.compareAtPrice)}</span>
                    )}
                  </td>
                  <td className="py-3 px-4">{stock}</td>
                  <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end">
                      <ProductActionsMenu product={p} backParam={backParam} />
                    </div>
                  </td>
                </tr>

                {hasVariants && open && (
                  <tr id={panelId} className="bg-cream/40">
                    <td colSpan={COLUMNS} className="px-4 pb-4 pt-1">
                      <div className="ml-[7.5rem] overflow-x-auto rounded-xl border border-sand bg-white">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-black/50 border-b border-sand">
                              <th className="py-2 pl-3 pr-2 w-10">#</th>
                              <th className="py-2 px-2 w-14">Image</th>
                              <th className="py-2 px-3">Variant</th>
                              <th className="py-2 px-3">SKU</th>
                              <th className="py-2 px-3">Price</th>
                              <th className="py-2 px-3">Stock</th>
                            </tr>
                          </thead>
                          <tbody>
                            {p.variants.map((v, i) => (
                              <tr key={v.id} className="border-b border-sand/60 last:border-b-0">
                                <td className="py-2 pl-3 pr-2 text-black/50">{i + 1}</td>
                                <td className="py-2 px-2">
                                  <Thumb src={v.image ?? p.images[0]} size="sm" />
                                </td>
                                <td className="py-2 px-3 font-medium">{v.name}</td>
                                <td className="py-2 px-3 font-mono text-black/60">{v.sku}</td>
                                <td className="py-2 px-3">
                                  {formatBdt(v.price ?? p.price)}
                                  {v.compareAtPrice && (
                                    <span className="ml-1.5 text-black/40 line-through">{formatBdt(v.compareAtPrice)}</span>
                                  )}
                                </td>
                                <td className="py-2 px-3">{v.stock}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}
