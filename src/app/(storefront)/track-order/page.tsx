import type { Metadata } from "next";
import { ExternalLink, PackageSearch, Truck } from "lucide-react";
import { publicApi, ApiError } from "@/lib/server/api";
import { formatBdt } from "@/lib/currency";
import { formatDateTime } from "@/lib/format-date";
import { toOrderStatus } from "@/lib/order-status";
import { BRAND } from "@/lib/brand";
import type { SearchParams } from "@/lib/list-params";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { ProductThumb } from "@/components/ui/ProductThumb";

export const metadata: Metadata = { title: "Track your order", robots: { index: false } };

type Tracking = {
  invoiceId: string;
  orderStatus: string;
  totalAmount: number;
  createdAt: string;
  items: { name: string; image: string | null; variantName: string | null; quantity: number; salePrice: number }[];
  shipment: {
    courierLabel: string;
    trackingCode: string | null;
    trackingUrl: string | null;
    statusLabel: string;
    events: { statusLabel: string; message: string | null; createdAt: string }[];
  } | null;
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

/** Order tracking by invoice number + phone (the same check the mobile app uses: GET /public/orders/track). */
export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const invoice = first(params.invoice).toUpperCase().slice(0, 20);
  const phone = first(params.phone).replace(/\D/g, "").slice(0, 11);

  let order: Tracking | null = null;
  let error: string | null = null;
  if (invoice && phone) {
    try {
      order = (await publicApi<Tracking>("/public/orders/track", { query: { invoiceId: invoice, phone }, revalidate: 0 })).data;
    } catch (err) {
      if (!(err instanceof ApiError) || err.status >= 500) throw err;
      error = err.message;
    }
  }

  const input = "w-full rounded-xl border border-sand bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand";
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold">Track your order</h1>
        <p className="mt-1 text-sm text-black/60">Enter the order number from your confirmation (for example {BRAND.invoicePrefix}1001) and the phone number you ordered with.</p>
      </div>

      <form method="get" className="surface rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 sm:items-end">
        <div>
          <label htmlFor="invoice" className="block text-sm font-medium mb-1">
            Order number
          </label>
          <input id="invoice" name="invoice" defaultValue={invoice} required placeholder={`${BRAND.invoicePrefix}1001`} className={`${input} uppercase`} />
        </div>
        <div>
          <label htmlFor="phone" className="block text-sm font-medium mb-1">
            Phone number
          </label>
          <input id="phone" name="phone" defaultValue={phone} required inputMode="numeric" placeholder="01712345678" className={input} />
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">
          <PackageSearch size={16} aria-hidden="true" /> Track
        </button>
      </form>

      {error && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200" role="alert">
          {error}
        </p>
      )}

      {order && (
        <div className="surface rounded-2xl p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold">Order #{order.invoiceId}</h2>
              <p className="text-xs text-black/50">
                Placed {formatDateTime(order.createdAt)} · {formatBdt(order.totalAmount)}
              </p>
            </div>
            <OrderStatusBadge status={toOrderStatus(order.orderStatus)} />
          </div>

          {order.shipment ? (
            <div className="rounded-xl bg-cream/60 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2 font-medium">
                  <Truck size={16} className="text-brand" aria-hidden="true" /> {order.shipment.courierLabel} · {order.shipment.statusLabel}
                </span>
                {order.shipment.trackingUrl ? (
                  <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                    Track with the courier {order.shipment.trackingCode && `(${order.shipment.trackingCode})`} <ExternalLink size={13} aria-hidden="true" />
                  </a>
                ) : (
                  order.shipment.trackingCode && <span className="font-mono text-xs">{order.shipment.trackingCode}</span>
                )}
              </div>
              <ol className="relative ml-1.5 flex flex-col gap-3 border-l border-sand pl-4">
                {[...order.shipment.events].reverse().map((e, i) => (
                  <li key={i} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-brand ring-2 ring-white" aria-hidden="true" />
                    <span className="font-medium">{e.statusLabel}</span> <span className="text-xs text-black/40">{formatDateTime(e.createdAt)}</span>
                    {e.message && <p className="text-xs text-black/60">{e.message}</p>}
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <p className="text-sm text-black/60">Your order has not been handed to a courier yet. We will send it soon.</p>
          )}

          <ul className="divide-y divide-sand/70">
            {order.items.map((item, i) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <ProductThumb src={item.image} size="sm" alt={item.name} />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="line-clamp-1 font-medium">{item.name}</span>
                  {item.variantName && <span className="text-xs text-black/50">{item.variantName}</span>}
                </span>
                <span className="text-sm text-black/70 whitespace-nowrap">
                  {item.quantity} × {formatBdt(item.salePrice)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
