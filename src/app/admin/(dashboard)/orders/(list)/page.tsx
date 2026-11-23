import { redirect } from "next/navigation";
import { getOrderStatusSummary, listOrdersPage } from "@/lib/repository";
import { ORDER_STATUSES, orderStatusLabel } from "@/lib/order-status";
import { hasAny, readChoice, readDate, readPaging, readText, SearchParams } from "@/lib/list-params";
import { OrdersTable } from "@/components/admin/OrdersTable";
import { listCouriers } from "@/lib/ops-repository";
import { OrderStatusCards } from "@/components/admin/OrderStatusCards";
import { AdminListView, ListFilter } from "@/components/admin/AdminListView";

export const metadata = { title: "Orders — Admin" };

// Fields the orders API can sort by (see the `sort` whitelist in src/server/modules/orders.ts).
const SORTS = [
  { value: "-createdAt", label: "Newest first" },
  { value: "createdAt", label: "Oldest first" },
  { value: "-totalAmount", label: "Total: high to low" },
  { value: "totalAmount", label: "Total: low to high" },
];

const FILTERS: ListFilter[] = [
  { kind: "search", name: "search", label: "Search", placeholder: "Invoice, phone or customer name" },
  {
    kind: "select",
    name: "status",
    label: "Order status",
    allLabel: "All statuses",
    options: ORDER_STATUSES.map((s) => ({ value: s, label: orderStatusLabel(s) })),
  },
  { kind: "sort" },
  { kind: "dateRange", from: "from", to: "to", label: "Order date" },
];

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { page, limit } = readPaging(params);
  const query = {
    page,
    limit,
    search: readText(params, "search"),
    status: readChoice(params, "status", ORDER_STATUSES),
    startDate: readDate(params, "from"),
    endDate: readDate(params, "to"),
    sort: readChoice(params, "sort", SORTS.map((s) => s.value)),
  };
  const [{ items: orders, pageInfo }, statusSummary, couriers] = await Promise.all([
    listOrdersPage(query),
    getOrderStatusSummary({ startDate: query.startDate, endDate: query.endDate }),
    listCouriers(),
  ]);
  const currentParams = () =>
    new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));

  // A page past the end (e.g. after filtering) goes to the last page that has results.
  if (orders.length === 0 && page > 1 && pageInfo.totalItems > 0) {
    const next = currentParams();
    next.set("page", String(pageInfo.totalPages));
    redirect(`/admin/orders?${next}`);
  }
  const filtered = hasAny(params, ["search", "status", "from", "to"]);

  // Status card links keep the other filters but start again from page 1.
  const hrefFor = (status: string | null) => {
    const next = currentParams();
    next.delete("page");
    if (status) next.set("status", status);
    else next.delete("status");
    const qs = next.toString();
    return `/admin/orders${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-2xl font-semibold">Orders</h1>
      <AdminListView filters={FILTERS} sortOptions={SORTS} defaultSort="-createdAt" pageInfo={pageInfo} itemLabel="orders">
        <div className="flex flex-col gap-4">
          <div className="surface rounded-2xl p-4">
            <OrderStatusCards
              summary={statusSummary}
              hrefFor={hrefFor}
              totalCaption={query.startDate || query.endDate ? "selected dates" : "all time"}
              active={query.status ?? null}
              highlight
              compact
            />
          </div>
          {orders.length === 0 ? (
            <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
              {filtered ? "No orders match these filters." : "No orders have been placed yet."}
            </div>
          ) : (
            <OrdersTable orders={orders} startIndex={(pageInfo.page - 1) * pageInfo.limit} couriers={couriers} />
          )}
        </div>
      </AdminListView>
    </div>
  );
}
