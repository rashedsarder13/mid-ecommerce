import { redirect } from "next/navigation";
import { listCustomersPage } from "@/lib/repository";
import { hasAny, readPaging, readText, SearchParams } from "@/lib/list-params";
import { CustomersTable } from "@/components/admin/CustomersTable";
import { AdminListView, ListFilter } from "@/components/admin/AdminListView";

export const metadata = { title: "Customers — Admin" };

const FILTERS: ListFilter[] = [
  { kind: "search", name: "search", label: "Search", placeholder: "Customer name or phone" },
];

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { page, limit } = readPaging(params);
  const { items: customers, pageInfo } = await listCustomersPage({ page, limit, search: readText(params, "search") });

  // A page past the end (e.g. after searching) goes to the last page that has results.
  if (customers.length === 0 && page > 1 && pageInfo.totalItems > 0) {
    const next = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    next.set("page", String(pageInfo.totalPages));
    redirect(`/admin/customers?${next}`);
  }
  const filtered = hasAny(params, ["search"]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-2xl font-semibold">Customers</h1>
      <AdminListView filters={FILTERS} sortOptions={[]} defaultSort="" pageInfo={pageInfo} itemLabel="customers">
        {customers.length === 0 ? (
          <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
            {filtered ? "No customers match this search." : "No customers yet. Customers appear here after their first order."}
          </div>
        ) : (
          <CustomersTable customers={customers} startIndex={(pageInfo.page - 1) * pageInfo.limit} />
        )}
      </AdminListView>
    </div>
  );
}
