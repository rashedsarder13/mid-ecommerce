"use client";

import { VariantBadge } from "@/components/ui/VariantBadge";
import { use } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { formatBdt } from "@/lib/currency";
import { readLastOrder } from "@/lib/store/last-order";
import { useMounted } from "@/lib/hooks/useMounted";
import { OrderStatusBadge } from "@/components/ui/OrderStatusBadge";
import { ProductThumb } from "@/components/ui/ProductThumb";
import { SkuLabel } from "@/components/ui/SkuText";

export default function OrderConfirmationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const mounted = useMounted();
  // Order lookup is admin-only on the backend, so the confirmation shows the order this browser just placed.
  const order = mounted ? readLastOrder(id) : null;

  if (!mounted) return <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 min-h-[40vh]" />;

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="surface rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center gap-3">
          <CheckCircle2 size={48} className="text-green-600" />
          <h1 className="font-display text-2xl font-semibold">Order Placed</h1>
          <p className="text-black/60 text-sm">
            Your order was received. The summary is only available in the browser that placed it — we will contact you to
            confirm delivery.
          </p>
          <Link href="/products" className="mt-2 bg-brand text-white font-semibold rounded-full px-6 py-3 hover:bg-brand-dark">
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="surface rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center gap-2 mb-6">
          <CheckCircle2 size={48} className="text-green-600" />
          <h1 className="font-display text-2xl font-semibold">Order Placed Successfully</h1>
          <p className="text-black/60 text-sm">Thank you, {order.customer.fullName}! Your order reference is:</p>
          <span className="font-display text-xl font-semibold text-brand tracking-wide">{order.reference}</span>
          <Link
            href={`/track-order?${new URLSearchParams({ invoice: order.reference, phone: order.customer.phone })}`}
            className="text-sm font-medium text-brand hover:underline"
          >
            Track this order
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
          <div>
            <h2 className="font-display font-semibold mb-2">Customer Details</h2>
            <ul className="text-sm text-black/70 space-y-1">
              <li>{order.customer.fullName}</li>
              <li>{order.customer.phone}</li>
              <li>{order.customer.area}</li>
              <li>{order.customer.address}</li>
              {order.customer.remarks && <li className="text-black/50 italic">Note: {order.customer.remarks}</li>}
            </ul>
          </div>
          <div>
            <h2 className="font-display font-semibold mb-2">Payment</h2>
            <p className="text-sm text-black/70">{order.paymentMethod}</p>
            <h2 className="font-display font-semibold mt-3 mb-1">Status</h2>
            <OrderStatusBadge status={order.status} />
          </div>
        </div>

        <h2 className="font-display font-semibold mb-3">Items</h2>
        <div className="flex flex-col gap-3 mb-6">
          {order.items.map((item, idx) => (
            <div key={idx} className="flex items-center gap-3 text-sm border-b border-sand pb-2">
              <ProductThumb src={item.image} size="md" alt={item.name} />
              <div className="flex-1 min-w-0">
                <p className="font-medium">{item.name}</p>
                <SkuLabel sku={item.sku} className="mt-1" />
                {item.variantName && <VariantBadge label={item.variantName} className="my-1" />}
                <p className="text-black/50 text-xs">Qty: {item.quantity}</p>
              </div>
              <span className="font-medium shrink-0">{formatBdt(item.unitPrice * item.quantity)}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1 text-sm mb-6">
          <div className="flex justify-between">
            <span className="text-black/60">Subtotal</span>
            <span>{formatBdt(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-black/60">Delivery Charge</span>
            <span>{formatBdt(order.shippingCharge)}</span>
          </div>
          <div className="flex justify-between text-base font-display font-semibold pt-2 border-t border-sand">
            <span>Total</span>
            <span className="text-brand">{formatBdt(order.total)}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link href="/products" className="flex-1 text-center bg-brand text-white font-semibold rounded-full py-3 hover:bg-brand-dark">
            Continue Shopping
          </Link>
          <Link href="/" className="flex-1 text-center border border-sand rounded-full py-3 font-medium hover:bg-sand">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
