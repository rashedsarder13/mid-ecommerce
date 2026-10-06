"use client";

import { VariantBadge } from "@/components/ui/VariantBadge";
import Link from "next/link";
import { Trash2, ShoppingBag } from "lucide-react";
import { useCartStore, cartSubtotal } from "@/lib/store/cart";
import { useMounted } from "@/lib/hooks/useMounted";
import { SafeImage } from "@/components/ui/SafeImage";
import { Price } from "@/components/ui/Price";
import { SkuLabel } from "@/components/ui/SkuText";
import { QuantityInput } from "@/components/ui/QuantityInput";
import { EmptyState } from "@/components/ui/EmptyState";

export default function CartPage() {
  const lines = useCartStore((s) => s.lines);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeLine = useCartStore((s) => s.removeLine);
  const mounted = useMounted();
  const subtotal = cartSubtotal(lines);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-6 flex items-center gap-2">
        <ShoppingBag className="text-brand" /> My Cart
      </h1>

      {!mounted ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl skeleton" />
          ))}
        </div>
      ) : lines.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          description="Add some beautiful yarn to get started."
          action={
            <Link href="/products" className="bg-brand text-white rounded-full px-5 py-2.5 font-medium hover:bg-brand-dark">
              Browse Products
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 flex flex-col gap-3">
            {lines.map((line) => (
              <div
                key={line.lineId}
                className="flex gap-3 sm:gap-4 surface surface-interactive rounded-2xl p-3 sm:p-4 items-center"
              >
                <Link href={`/products/${line.productSlug}`} className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-xl overflow-hidden bg-cream">
                  <SafeImage src={line.image} alt={line.name} fill sizes="96px" className="object-contain" />
                </Link>
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <Link href={`/products/${line.productSlug}`} className="font-medium text-sm sm:text-base hover:text-brand line-clamp-1">
                    {line.name}
                  </Link>
                  <SkuLabel sku={line.sku} />
                  {line.variantName && <VariantBadge label={line.variantName} />}
                  <Price amountBdt={line.unitPrice} className="text-sm font-semibold text-brand" />
                  <div className="flex items-center justify-between mt-1">
                    <QuantityInput value={line.quantity} max={line.maxStock} onChange={(q) => setQuantity(line.lineId, q)} />
                    <button
                      onClick={() => removeLine(line.lineId)}
                      aria-label={`Remove ${line.name} from cart`}
                      className="p-2 rounded-full hover:bg-sand text-black/50 hover:text-red-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="hidden sm:block text-right font-display font-semibold text-brand shrink-0">
                  <Price amountBdt={line.unitPrice * line.quantity} />
                </div>
              </div>
            ))}
          </div>

          <div className="surface rounded-2xl p-5 h-fit sticky top-24">
            <h2 className="font-display font-semibold text-lg mb-4">Order Summary</h2>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-black/60">Subtotal</span>
              <Price amountBdt={subtotal} className="font-medium" />
            </div>
            <p className="text-xs text-black/40 mb-4">Shipping calculated at checkout.</p>
            <Link
              href="/checkout"
              className="block text-center bg-brand text-white font-semibold rounded-full py-3 hover:bg-brand-dark transition-colors"
            >
              Proceed to Checkout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
