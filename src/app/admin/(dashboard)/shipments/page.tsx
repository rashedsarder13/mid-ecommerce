import Link from "next/link";
import { CheckCircle2, CircleDashed, ExternalLink, Banknote, Truck, Undo2 } from "lucide-react";
import { getShipmentStats, listCouriers, listShipmentsPage } from "@/lib/ops-repository";
import { hasAny, readChoice, readDate, readPaging, readText, type SearchParams } from "@/lib/list-params";
import { formatBdt } from "@/lib/currency";
import { formatDateTime } from "@/lib/format-date";
import { AdminListView, type ListFilter } from "@/components/admin/AdminListView";
import { ShipmentStatusBadge, StatCard } from "@/components/admin/ops/ui";
import { BalanceButton, SyncAllButton } from "@/components/admin/ops/ShipmentActions";

export const metadata = { title: "Shipments — Admin" };

const COURIERS = ["steadfast", "pathao", "redx", "manual"] as const;
const STATUSES = ["open", "pending", "in_transit", "on_hold", "delivered", "partial_delivered", "returned", "cancelled"] as const;

export default async function ShipmentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { page, limit } = readPaging(params);
  const status = readChoice(params, "status", STATUSES);
  const [stats, couriers, { items, pageInfo }] = await Promise.all([
    getShipmentStats(),
    listCouriers(),
    listShipmentsPage({
      page,
      limit,
      search: readText(params, "search"),
      courier: readChoice(params, "courier", COURIERS),
      status,
      active: status === "cancelled" ? "all" : undefined,
      startDate: readDate(params, "from"),
      endDate: readDate(params, "to"),
    }),
  ]);
  const apiCouriers = couriers.filter((c) => c.code !== "manual");

  const filters: ListFilter[] = [
    { kind: "search", name: "search", label: "Search", placeholder: "Invoice, phone, name, consignment or tracking code" },
    { kind: "select", name: "courier", label: "Courier", allLabel: "All couriers", options: couriers.map((c) => ({ value: c.code, label: c.label })) },
    {
      kind: "select",
      name: "status",
      label: "Status",
      allLabel: "All statuses",
      options: [
        { value: "open", label: "Open (not finished)" },
        { value: "pending", label: "Awaiting pickup" },
        { value: "in_transit", label: "In transit" },
        { value: "on_hold", label: "On hold" },
        { value: "delivered", label: "Delivered" },
        { value: "partial_delivered", label: "Partially delivered" },
        { value: "returned", label: "Returned" },
        { value: "cancelled", label: "Cancelled" },
      ],
    },
    { kind: "dateRange", from: "from", to: "to", label: "Booked" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Shipments</h1>
        <SyncAllButton />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={CircleDashed} label="Open parcels" value={stats.open} hint={`${stats.byStatus.pending ?? 0} awaiting pickup · ${stats.byStatus.on_hold ?? 0} on hold`} />
        <StatCard icon={Banknote} tone="warn" label="Cash on the way (COD)" value={formatBdt(stats.codPending)} />
        <StatCard icon={CheckCircle2} tone="ok" label="Delivered" value={(stats.byStatus.delivered ?? 0) + (stats.byStatus.partial_delivered ?? 0)} hint={`${formatBdt(stats.codCollected)} collected`} />
        <StatCard icon={Undo2} tone={stats.byStatus.returned ? "danger" : "default"} label="Returned" value={stats.byStatus.returned ?? 0} />
      </div>

      <div className="surface rounded-2xl p-4">
        <h2 className="mb-3 text-sm font-semibold">Couriers</h2>
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {apiCouriers.map((c) => (
            <li key={c.code} className="rounded-xl border border-sand p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium flex items-center gap-1.5">
                  <Truck size={15} className="text-brand" aria-hidden="true" /> {c.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                    c.configured ? "bg-teal-50 text-teal-800 ring-teal-200" : "bg-black/[0.03] text-black/50 ring-black/10"
                  }`}
                >
                  {c.configured ? "Connected" : "Not set up"}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-black/55">
                {c.configured
                  ? c.webhookConfigured
                    ? "Status updates arrive by webhook."
                    : "Webhook secret not set: statuses update only when refreshed."
                  : `Missing: ${c.missing.join(", ")}`}
              </p>
              {c.configured && c.supportsBalance && (
                <div className="mt-1.5">
                  <BalanceButton courier={c.code} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      <AdminListView filters={filters} sortOptions={[]} defaultSort="" pageInfo={pageInfo} itemLabel="shipments">
        {items.length === 0 ? (
          <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
            {hasAny(params, ["search", "courier", "status", "from", "to"])
              ? "No shipments match these filters."
              : "No shipments yet. Open an order and book it with a courier, or select orders in the list and book them together."}
          </div>
        ) : (
          <div className="surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-3">Courier</th>
                    <th className="py-3 px-3">Tracking</th>
                    <th className="py-3 px-3 text-right">COD</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Booked</th>
                    <th className="py-3 px-3">Last update</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s) => (
                    <tr key={s.id} className={`border-b border-sand/60 last:border-b-0 hover:bg-cream/50 ${s.isActive ? "" : "opacity-60"}`}>
                      <td className="py-2.5 px-4">
                        <Link href={`/admin/orders/${s.orderId}`} className="font-medium hover:text-brand">
                          #{s.order?.invoiceId}
                        </Link>
                        <span className="block text-xs text-black/50">
                          {s.order?.orderName} · {s.order?.orderPhone}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{s.courierLabel}</td>
                      <td className="py-2.5 px-3 font-mono text-xs">
                        {s.trackingUrl ? (
                          <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                            {s.trackingCode ?? s.consignmentId} <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        ) : (
                          (s.trackingCode ?? s.consignmentId ?? "—")
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">{formatBdt(s.codAmount)}</td>
                      <td className="py-2.5 px-3">
                        <ShipmentStatusBadge status={s.status} label={s.statusLabel} />
                        {s.lastError && (
                          <span className="block text-[11px] text-amber-700" title={s.lastError}>
                            check failed
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-black/60">{formatDateTime(s.createdAt)}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-black/60">{formatDateTime(s.updatedAt)}</td>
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
