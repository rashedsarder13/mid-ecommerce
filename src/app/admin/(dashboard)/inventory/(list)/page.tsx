import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Boxes, History, PackageX, Wallet } from "lucide-react";
import { getInventorySummary, listInventoryPage } from "@/lib/ops-repository";
import { listCategories } from "@/lib/repository";
import { hasAny, readChoice, readPaging, readText, type SearchParams } from "@/lib/list-params";
import { formatBdt } from "@/lib/currency";
import { AdminListView, type ListFilter } from "@/components/admin/AdminListView";
import { InventoryTable } from "@/components/admin/ops/InventoryTable";
import { SkuScanner } from "@/components/admin/ops/SkuScanner";
import { StatCard } from "@/components/admin/ops/ui";

export const metadata = { title: "Inventory — Admin" };

const STATUSES = ["attention", "low_stock", "out_of_stock", "in_stock", "untracked"] as const;
const SORTS = ["name", "-name", "sku", "quantity", "-quantity", "-updatedAt"] as const;

export default async function AdminInventoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { page, limit } = readPaging(params);
  const status = readChoice(params, "status", STATUSES);
  const sort = readChoice(params, "sort", SORTS);
  const categoryId = readText(params, "category", 10);
  const search = readText(params, "search");

  const [summary, { items, pageInfo }, categories] = await Promise.all([
    getInventorySummary(),
    listInventoryPage({ page, limit, status, sort, search, categoryId: categoryId && /^\d+$/.test(categoryId) ? categoryId : undefined }),
    listCategories(),
  ]);
  if (items.length === 0 && page > 1 && pageInfo.totalItems > 0) {
    const next = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    next.set("page", String(pageInfo.totalPages));
    redirect(`/admin/inventory?${next}`);
  }

  const filters: ListFilter[] = [
    { kind: "search", name: "search", label: "Search", placeholder: "SKU or product name" },
    {
      kind: "select",
      name: "status",
      label: "Stock status",
      allLabel: "All SKUs",
      options: [
        { value: "attention", label: "Needs attention (low + out)" },
        { value: "low_stock", label: "Low stock" },
        { value: "out_of_stock", label: "Out of stock" },
        { value: "in_stock", label: "In stock" },
        { value: "untracked", label: "Not tracked" },
      ],
    },
    { kind: "select", name: "category", label: "Category", allLabel: "All categories", options: categories.map((c) => ({ value: c.id, label: c.name })), searchable: true },
    { kind: "sort" },
  ];
  const attention = summary.lowStock + summary.outOfStock;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Inventory</h1>
        <Link
          href="/admin/inventory/movements"
          className="inline-flex items-center gap-1.5 rounded-full border border-sand bg-white px-4 py-2 text-sm font-medium hover:border-brand hover:text-brand"
        >
          <History size={16} /> Stock history
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Boxes} label={`Units in stock · ${summary.trackedSkus} tracked SKUs`} value={summary.totalUnits.toLocaleString("en-US")} />
        <StatCard icon={AlertTriangle} tone={summary.lowStock ? "warn" : "ok"} label={`Low stock (≤ ${summary.lowStockThreshold} by default)`} value={summary.lowStock} />
        <StatCard icon={PackageX} tone={summary.outOfStock ? "danger" : "ok"} label="Out of stock" value={summary.outOfStock} />
        <StatCard icon={Wallet} label="Stock value at selling price" value={formatBdt(summary.stockValue)} hint={`${formatBdt(summary.retailValue)} at regular price`} />
      </div>

      {attention > 0 && status !== "attention" && (
        <Link
          href="/admin/inventory?status=attention"
          className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200 hover:bg-amber-100"
        >
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            <strong>{attention}</strong> {attention === 1 ? "SKU needs" : "SKUs need"} restocking. Show them →
          </span>
        </Link>
      )}

      <SkuScanner />

      <AdminListView
        filters={filters}
        sortOptions={[
          { value: "name", label: "Product A–Z" },
          { value: "-name", label: "Product Z–A" },
          { value: "sku", label: "SKU" },
          { value: "quantity", label: "Stock: low to high" },
          { value: "-quantity", label: "Stock: high to low" },
          { value: "-updatedAt", label: "Recently changed" },
        ]}
        defaultSort="name"
        pageInfo={pageInfo}
        itemLabel="SKUs"
      >
        {items.length === 0 ? (
          <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
            {hasAny(params, ["search", "status", "category"]) ? "No SKUs match these filters." : "No products yet. Add products to manage their stock here."}
          </div>
        ) : (
          <InventoryTable items={items} startIndex={(pageInfo.page - 1) * pageInfo.limit} />
        )}
      </AdminListView>
    </div>
  );
}
