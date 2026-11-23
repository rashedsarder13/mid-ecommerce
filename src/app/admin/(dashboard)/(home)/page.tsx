import Link from "next/link";
import { Package, Users, ClipboardList, Banknote, AlertTriangle, Truck, PackageX } from "lucide-react";
import { getInventorySummary, getShipmentStats } from "@/lib/ops-repository";
import { getDashboardReport } from "@/lib/repository";
import { formatBdt } from "@/lib/currency";
import { formatDate, formatDateTime } from "@/lib/format-date";
import { DASHBOARD_RANGES, DEFAULT_DASHBOARD_RANGE } from "@/lib/dashboard-ranges";
import type { SearchParams } from "@/lib/list-params";
import { paymentStatusLabel, paymentStatusStyle, toOrderStatus } from "@/lib/order-status";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { ProductThumb } from "@/components/ui/ProductThumb";
import { OrderStatusCards } from "@/components/admin/OrderStatusCards";
import { DashboardRangeFilter } from "@/components/admin/DashboardRangeFilter";

export const metadata = { title: "Dashboard — Admin" };

function readDays(params: SearchParams): number {
  const raw = Array.isArray(params.days) ? params.days[0] : params.days;
  const n = Number(raw);
  return DASHBOARD_RANGES.some((r) => r.days === n) ? n : DEFAULT_DASHBOARD_RANGE;
}

function rangeLabel(n: number): string {
  return DASHBOARD_RANGES.find((r) => r.days === n)?.label ?? `${n} days`;
}

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const days = readDays(await searchParams);
  const [report, stock, shipping] = await Promise.all([getDashboardReport(days), getInventorySummary(), getShipmentStats()]);
  const { summaryCards, salesOverview, recentOrders, topProducts, orderStatusSummary } = report;
  const label = rangeLabel(summaryCards.rangeInDays);

  const cards = [
    { label: "Total Products", value: summaryCards.totalProducts, icon: Package },
    { label: "Customers", value: summaryCards.totalCustomers, icon: Users },
    { label: `Orders (last ${label})`, value: summaryCards.totalOrders, icon: ClipboardList },
    { label: `Sales (last ${label})`, value: formatBdt(summaryCards.totalSoldAmount), icon: Banknote },
  ];

  const periods = [
    { label: "Today", data: salesOverview.today },
    { label: "Yesterday", data: salesOverview.yesterday },
    { label: "Last 7 days", data: salesOverview.last7Days },
    { label: "Last 30 days", data: salesOverview.last30Days },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Dashboard</h1>
        <DashboardRangeFilter days={days} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="surface rounded-2xl p-5 flex flex-col gap-2">
            <c.icon className="text-brand" size={22} />
            <span className="text-2xl font-display font-semibold">{c.value}</span>
            <span className="text-xs text-black/50">{c.label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link href="/admin/inventory?status=low_stock" className="surface rounded-2xl p-4 flex items-center gap-3 hover:ring-1 hover:ring-amber-300">
          <AlertTriangle className={stock.lowStock ? "text-amber-600" : "text-black/30"} size={20} aria-hidden="true" />
          <span className="text-sm">
            <strong className="font-display text-lg">{stock.lowStock}</strong> low-stock {stock.lowStock === 1 ? "SKU" : "SKUs"}
          </span>
        </Link>
        <Link href="/admin/inventory?status=out_of_stock" className="surface rounded-2xl p-4 flex items-center gap-3 hover:ring-1 hover:ring-red-300">
          <PackageX className={stock.outOfStock ? "text-red-600" : "text-black/30"} size={20} aria-hidden="true" />
          <span className="text-sm">
            <strong className="font-display text-lg">{stock.outOfStock}</strong> out of stock
          </span>
        </Link>
        <Link href="/admin/shipments?status=open" className="surface rounded-2xl p-4 flex items-center gap-3 hover:ring-1 hover:ring-brand/40">
          <Truck className="text-brand" size={20} aria-hidden="true" />
          <span className="text-sm">
            <strong className="font-display text-lg">{shipping.open}</strong> parcels on the way · {formatBdt(shipping.codPending)} COD
          </span>
        </Link>
      </div>

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display font-semibold text-lg mb-4">Sales Overview</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {periods.map((p) => (
            <div key={p.label} className="rounded-xl border border-sand bg-cream/40 p-4 flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-black/50">{p.label}</span>
              <span className="text-xl font-display font-semibold">{formatBdt(p.data.revenue)}</span>
              <div className="flex items-center justify-between text-xs text-black/60">
                <span>
                  {p.data.orders} {p.data.orders === 1 ? "order" : "orders"}
                </span>
                <span>Avg {formatBdt(p.data.avgOrderValue)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="surface rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-lg">Order Status</h2>
          <span className="text-sm text-black/50">
            {orderStatusSummary.total} total (last {label})
          </span>
        </div>
        <OrderStatusCards
          summary={orderStatusSummary}
          hrefFor={(s) => (s ? `/admin/orders?status=${s}` : "/admin/orders")}
          totalCaption={`last ${label}`}
          compact
        />
      </div>

      <div className="surface rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-lg">Recent Orders</h2>
          <Link href="/admin/orders" className="text-sm font-medium text-brand hover:underline">
            View all
          </Link>
        </div>
        {recentOrders.length === 0 ? (
          <p className="text-sm text-black/50">No orders yet. Orders placed by customers will show up here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-black/50 border-b border-sand">
                  <th className="py-2 pr-4 w-10">#</th>
                  <th className="py-2 pr-4">Invoice</th>
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Total</th>
                  <th className="py-2 pr-4">Payment</th>
                  <th className="py-2 pr-4">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((o, index) => (
                  <tr key={o.id} className="border-b border-sand/60">
                    <td className="py-2 pr-4 text-black/50">{index + 1}</td>
                    <td className="py-2 pr-4 font-medium">
                      <Link href={`/admin/orders/${o.id}`} className="hover:underline">
                        {o.invoiceId}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{o.orderName}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      <span title={formatDateTime(o.createdAt)}>{formatDate(o.createdAt)}</span>
                    </td>
                    <td className="py-2 pr-4">{formatBdt(o.totalAmount)}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${paymentStatusStyle(o.paymentStatus)}`}
                      >
                        {paymentStatusLabel(o.paymentStatus)}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      <OrderStatusBadge status={toOrderStatus(o.orderStatus)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="surface rounded-2xl p-5">
        <h2 className="font-display font-semibold text-lg mb-4">Top Products</h2>
        {topProducts.length === 0 ? (
          <p className="text-sm text-black/50">No sales yet. Best-selling products will show up here.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {topProducts.map((p) => (
              <li key={p.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 border-b border-sand/60 pb-2">
                <ProductThumb src={p.thumbnailImage} size="sm" alt={p.name} />
                <span className="min-w-0 flex-1 font-medium">{p.name}</span>
                <span className="text-black/70 whitespace-nowrap">
                  {p.minPrice === p.maxPrice ? formatBdt(p.minPrice) : `${formatBdt(p.minPrice)} – ${formatBdt(p.maxPrice)}`}
                </span>
                <span className="text-black/50 whitespace-nowrap">{p.soldCount} sold</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
