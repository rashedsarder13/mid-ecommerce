import Link from "next/link";
import { ArrowLeft, Printer, Truck, User, Phone, MapPin, StickyNote, Hash, CalendarClock, Wallet, CreditCard, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatDateTime } from "@/lib/format-date";
import { PaymentStatusSelect } from "@/components/admin/PaymentStatusSelect";
import { VariantBadge } from "@/components/ui/VariantBadge";
import { ProductThumb } from "@/components/ui/ProductThumb";
import { SkuText } from "@/components/ui/SkuText";
import { notFound } from "next/navigation";
import { getOrderById } from "@/lib/repository";
import { formatBdt } from "@/lib/currency";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";
import { ShipmentPanel } from "@/components/admin/ops/ShipmentPanel";
import { listCouriers, listOrderShipments } from "@/lib/ops-repository";

export const metadata = { title: "Order Details — Admin" };

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string | string[] }>;
}) {
  const { id } = await params;
  const { back } = await searchParams;
  // `back` is the orders list's query string (filters, search, page) so returning restores the list as it was.
  const rawBack = Array.isArray(back) ? back[0] : back;
  const backQuery = rawBack && !/[#\/\\]/.test(rawBack) ? new URLSearchParams(rawBack).toString() : "";
  const backHref = backQuery ? `/admin/orders?${backQuery}` : "/admin/orders";
  const order = await getOrderById(id);
  if (!order) notFound();
  const [couriers, shipments] = await Promise.all([listCouriers(), listOrderShipments(order.id)]);

  const itemCount = order.items.length;
  const itemsTotal = order.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div className="flex flex-col gap-3">
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to orders
        </Link>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="font-display text-2xl font-semibold">Order #{order.reference}</h1>
        <div className="flex items-center gap-2">
          <Link
            href={`/admin/invoices?${new URLSearchParams({ ids: order.id, back: `/admin/orders/${order.id}`, print: "1" })}`}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 rounded-full border border-sand bg-white px-4 py-2 text-sm font-medium hover:border-brand hover:text-brand"
          >
            <Printer size={16} /> Print Invoice
          </Link>
          <OrderStatusSelect orderId={order.id} status={order.status} reference={order.reference} />
        </div>
      </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="surface rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display font-semibold">Customer</h2>
            {order.customer.area && (
              <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1 text-xs font-medium text-black/70 ring-1 ring-inset ring-sand">
                <Truck size={12} aria-hidden="true" /> {order.customer.area}
              </span>
            )}
          </div>
          <dl className="flex flex-col gap-3.5">
            <InfoRow icon={User} label="Name"><span className="font-medium">{order.customer.fullName}</span></InfoRow>
            <InfoRow icon={Phone} label="Phone">
              <a href={`tel:${order.customer.phone}`} className="font-medium hover:text-brand">{order.customer.phone}</a>
            </InfoRow>
            <InfoRow icon={MapPin} label="Delivery address">
              <span className="whitespace-pre-line leading-relaxed text-black/80">{order.customer.address}</span>
            </InfoRow>
          </dl>
          {order.customer.remarks && (
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-900 ring-1 ring-inset ring-amber-200">
              <StickyNote size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p><span className="font-semibold">Delivery note:</span> {order.customer.remarks}</p>
            </div>
          )}
        </div>
        <div className="surface rounded-2xl p-5">
          <h2 className="mb-4 font-display font-semibold">Order Info</h2>
          <dl className="flex flex-col gap-3.5">
            <InfoRow icon={Hash} label="Invoice No."><span className="font-medium">#{order.reference}</span></InfoRow>
            <InfoRow icon={CalendarClock} label="Placed on">{formatDateTime(order.createdAt)}</InfoRow>
            <InfoRow icon={Wallet} label="Payment method">{order.paymentMethod}</InfoRow>
            <InfoRow icon={CreditCard} label="Payment status">
              <PaymentStatusSelect orderId={order.id} status={order.paymentStatus} reference={order.reference} />
            </InfoRow>
          </dl>
        </div>
      </div>

      <ShipmentPanel
        orderId={order.id}
        orderStatus={order.status}
        total={order.total}
        paymentStatus={order.paymentStatus}
        remarks={order.customer.remarks}
        couriers={couriers}
        shipments={shipments}
      />

      <div className="surface rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-display font-semibold">Items</h2>
          <span className="inline-flex items-center rounded-full bg-cream px-2.5 py-1 text-xs font-medium text-black/70 ring-1 ring-inset ring-sand">
            {itemCount} {itemCount === 1 ? "item" : "items"}
          </span>
        </div>

        <div className="hidden sm:grid grid-cols-[1fr_6rem_4rem_6rem] gap-4 border-b border-sand pb-2 text-xs font-medium uppercase tracking-wide text-black/50">
          <span>Product</span>
          <span className="text-right">Unit price</span>
          <span className="text-center">Qty</span>
          <span className="text-right">Total</span>
        </div>

        <ul className="divide-y divide-sand/70">
          {order.items.map((item, idx) => (
            <li key={idx} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_6rem_4rem_6rem] items-center gap-x-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumb src={item.image} size="lg" alt={item.name} />
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-medium leading-snug">{item.name}</p>
                  <SkuText sku={item.sku} className="mt-0.5" />
                  {item.variantName && <VariantBadge label={item.variantName} className="mt-1" />}
                  <p className="mt-1 text-xs text-black/50 sm:hidden">
                    {formatBdt(item.unitPrice)} × {item.quantity}
                  </p>
                </div>
              </div>
              <span className="hidden text-right text-sm text-black/70 sm:block">{formatBdt(item.unitPrice)}</span>
              <span className="hidden text-center text-sm text-black/70 sm:block">{item.quantity}</span>
              <span className="text-right text-sm font-semibold">{formatBdt(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-1 flex flex-col items-end gap-2 border-t border-sand pt-4">
          <dl className="flex w-full flex-col gap-2 rounded-xl bg-cream/60 p-4 text-sm sm:w-80">
            <div className="flex justify-between gap-4">
              <dt className="text-black/60">Subtotal</dt>
              <dd>{formatBdt(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-black/60">Delivery charge{order.customer.area ? ` (${order.customer.area})` : ""}</dt>
              <dd>{formatBdt(order.shippingCharge)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-sand pt-2 font-display text-base font-semibold">
              <dt>Total</dt>
              <dd className="text-brand">{formatBdt(order.total)}</dd>
            </div>
          </dl>
          {itemsTotal !== order.subtotal && (
            <p className="flex w-full items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-inset ring-amber-200 sm:w-80">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Items add up to {formatBdt(itemsTotal)}, but this order&apos;s saved subtotal is {formatBdt(order.subtotal)}.
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-cream text-brand" aria-hidden="true">
        <Icon size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-black/50">{label}</dt>
        <dd className="mt-0.5 text-sm text-ink break-words">{children}</dd>
      </div>
    </div>
  );
}
