import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { listStockMovementsPage, listStockReasons } from "@/lib/ops-repository";
import { hasAny, readChoice, readDate, readPaging, readText, type SearchParams } from "@/lib/list-params";
import { formatDateTime } from "@/lib/format-date";
import { AdminListView, type ListFilter } from "@/components/admin/AdminListView";

export const metadata = { title: "Stock History — Admin" };

export default async function StockMovementsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { page, limit } = readPaging(params);
  const reasons = await listStockReasons();
  const reason = readChoice(params, "reason", reasons.map((r) => r.value));
  const direction = readChoice(params, "direction", ["in", "out"] as const);
  const sku = readText(params, "sku", 32);
  const { items, pageInfo } = await listStockMovementsPage({
    page,
    limit,
    search: readText(params, "search"),
    reason,
    direction,
    sku,
    startDate: readDate(params, "from"),
    endDate: readDate(params, "to"),
  });

  const filters: ListFilter[] = [
    { kind: "search", name: "search", label: "Search", placeholder: "SKU, product or reference (invoice id)" },
    { kind: "select", name: "reason", label: "Reason", allLabel: "All reasons", options: reasons.map((r) => ({ value: r.value, label: r.label })) },
    { kind: "select", name: "direction", label: "Direction", allLabel: "In and out", options: [{ value: "in", label: "Stock in" }, { value: "out", label: "Stock out" }] },
    { kind: "dateRange", from: "from", to: "to", label: "Date" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link href="/admin/inventory" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand">
          <ArrowLeft size={16} aria-hidden="true" /> Back to inventory
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-display text-2xl font-semibold">Stock history{sku ? ` · ${sku.toUpperCase()}` : ""}</h1>
          {sku && (
            <Link href="/admin/inventory/movements" className="text-sm font-medium text-brand hover:underline">
              Show all SKUs
            </Link>
          )}
        </div>
        <p className="text-sm text-black/60">Every change of stock: sales, cancelled or returned orders, product edits and manual adjustments.</p>
      </div>

      <AdminListView filters={filters} sortOptions={[]} defaultSort="" pageInfo={pageInfo} itemLabel="movements">
        {items.length === 0 ? (
          <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
            {hasAny(params, ["search", "reason", "direction", "from", "to", "sku"]) ? "No stock changes match these filters." : "No stock changes yet."}
          </div>
        ) : (
          <div className="surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
                    <th className="py-3 px-4">When</th>
                    <th className="py-3 px-3">Product / SKU</th>
                    <th className="py-3 px-3 text-right">Change</th>
                    <th className="py-3 px-3 text-right">Stock after</th>
                    <th className="py-3 px-3">Reason</th>
                    <th className="py-3 px-3">Reference / note</th>
                    <th className="py-3 px-3">By</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((m) => (
                    <tr key={m.id} className="border-b border-sand/60 last:border-b-0 hover:bg-cream/50">
                      <td className="py-2.5 px-4 whitespace-nowrap text-black/70">{formatDateTime(m.createdAt)}</td>
                      <td className="py-2.5 px-3">
                        <span className="block line-clamp-1 font-medium">{m.productName ?? <span className="text-black/40">Deleted product</span>}</span>
                        <Link href={`/admin/inventory/movements?sku=${encodeURIComponent(m.sku)}`} className="font-mono text-xs text-black/50 hover:text-brand">
                          {m.sku}
                        </Link>
                      </td>
                      <td className={`py-2.5 px-3 text-right font-semibold tabular-nums ${m.change > 0 ? "text-teal-700" : "text-red-600"}`}>
                        {m.change > 0 ? `+${m.change}` : m.change}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-black/70">
                        {m.quantityBefore} → <span className="font-medium text-ink">{m.quantityAfter}</span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{m.reasonLabel}</td>
                      <td className="py-2.5 px-3 max-w-xs">
                        {m.reference && <span className="block font-medium">{m.reference}</span>}
                        {m.note && <span className="block text-xs text-black/50 line-clamp-2">{m.note}</span>}
                        {!m.reference && !m.note && <span className="text-black/30">—</span>}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-black/60">{m.admin?.email ?? (["sale", "sale_reversed", "sale_reinstated"].includes(m.reason) ? "System" : "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </AdminListView>
    </div>
  );
}
