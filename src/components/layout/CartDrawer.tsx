"use client";

import { VariantBadge } from "@/components/ui/VariantBadge";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { cartCount, cartSubtotal, useCartStore } from "@/lib/store/cart";
import { useCartDrawer } from "@/lib/store/cart-drawer";
import { cartLineSkusAction } from "@/lib/actions/orders";
import { useMounted } from "@/lib/hooks/useMounted";
import { SafeImage } from "@/components/ui/SafeImage";
import { Price } from "@/components/ui/Price";
import { SkuLabel } from "@/components/ui/SkuText";

/** Slide-in mini cart: opened from the header cart icon and whenever an item is added. */
export function CartDrawer() {
  const open = useCartDrawer((s) => s.open);
  const setOpen = useCartDrawer((s) => s.setOpen);
  const pathname = usePathname();
  const mounted = useMounted();
  const closeRef = useRef<HTMLButtonElement>(null);

  const lines = useCartStore((s) => s.lines);
  const removeLine = useCartStore((s) => s.removeLine);
  const setQuantity = useCartStore((s) => s.setQuantity);

  const items = mounted ? lines : [];
  const count = cartCount(items);
  const subtotal = cartSubtotal(items);

  // Close on navigation, Escape, and lock page scroll while open.
  useEffect(() => setOpen(false), [pathname, setOpen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, setOpen]);

  // Lines saved before SKUs were tracked: look them up once so cart and checkout can show them.
  const setSkus = useCartStore((s) => s.setSkus);
  const skuLookedUp = useRef(new Set<string>());
  useEffect(() => {
    if (!mounted) return;
    const missing = lines.filter((l) => !l.sku && !skuLookedUp.current.has(l.lineId));
    if (missing.length === 0) return;
    missing.forEach((l) => skuLookedUp.current.add(l.lineId));
    cartLineSkusAction(missing.map(({ lineId, productSlug, variantId }) => ({ lineId, productSlug, variantId })))
      .then(setSkus)
      .catch(() => {});
  }, [mounted, lines, setSkus]);

  return (
    <div className={`fixed inset-0 z-[60] ${open ? "" : "pointer-events-none"}`} aria-hidden={!open} inert={!open}>
      <div
        onClick={() => setOpen(false)}
        className={`absolute inset-0 bg-ink/50 backdrop-blur-[2px] transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className={`absolute right-0 top-0 bottom-0 flex w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between border-b border-sand px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag size={20} className="text-brand" />
            <h2 className="font-display text-lg font-semibold">Shopping Cart</h2>
            {count > 0 && (
              <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">
                {count} {count === 1 ? "item" : "items"}
              </span>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close cart"
            className="rounded-full p-2 hover:bg-sand focus-ring transition-colors"
          >
            <X size={20} />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
            <span className="rounded-full bg-brand/10 p-5">
              <ShoppingBag size={32} className="text-brand" />
            </span>
            <h3 className="font-display text-lg font-semibold">Your cart is empty</h3>
            <p className="text-sm text-black/60">Looks like you haven&apos;t added anything yet.</p>
            <Link
              href="/products"
              onClick={() => setOpen(false)}
              className="mt-2 rounded-full bg-brand px-6 py-2.5 font-semibold text-white hover:bg-brand-dark"
            >
              Start Shopping
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-sand overflow-y-auto px-5">
              {items.map((line) => (
                <li key={line.lineId} className="flex gap-4 py-4">
                  <Link
                    href={`/products/${line.productSlug}`}
                    onClick={() => setOpen(false)}
                    className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-cream"
                  >
                    <SafeImage src={line.image} alt={line.name} fill sizes="80px" className="object-contain" />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/products/${line.productSlug}`}
                        onClick={() => setOpen(false)}
                        className="line-clamp-2 text-sm font-medium leading-snug hover:text-brand"
                      >
                        {line.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeLine(line.lineId)}
                        aria-label={`Remove ${line.name}`}
                        className="-mr-1 shrink-0 rounded-full p-1.5 text-black/40 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <SkuLabel sku={line.sku} className="mt-1" />
                    {line.variantName && <VariantBadge label={line.variantName} className="mt-1" />}

                    <div className="mt-auto flex items-end justify-between pt-3">
                      <div className="inline-flex items-center rounded-full border border-sand">
                        <button
                          type="button"
                          onClick={() => setQuantity(line.lineId, line.quantity - 1)}
                          disabled={line.quantity <= 1}
                          aria-label="Decrease quantity"
                          className="rounded-l-full p-1.5 hover:bg-sand disabled:opacity-30"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-8 text-center text-sm font-medium" aria-live="polite">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(line.lineId, line.quantity + 1)}
                          disabled={line.quantity >= line.maxStock}
                          aria-label="Increase quantity"
                          className="rounded-r-full p-1.5 hover:bg-sand disabled:opacity-30"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <div className="text-right">
                        <Price amountBdt={line.unitPrice * line.quantity} className="text-sm font-semibold" />
                        {line.quantity > 1 && (
                          <p className="text-[11px] text-black/40">
                            <Price amountBdt={line.unitPrice} /> each
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <footer className="border-t border-sand bg-cream/50 px-5 pt-4 pb-5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-black/60">Subtotal</span>
                <Price amountBdt={subtotal} className="font-display text-xl font-semibold" />
              </div>
              <p className="mt-1 text-xs text-black/50">Delivery charge is added at checkout.</p>
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href="/checkout"
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-brand py-3 text-center font-semibold text-white transition-colors hover:bg-brand-dark"
                >
                  Checkout
                </Link>
                <Link
                  href="/cart"
                  onClick={() => setOpen(false)}
                  className="rounded-full border-2 border-brand py-2.5 text-center font-semibold text-brand transition-colors hover:bg-brand hover:text-white"
                >
                  View Cart
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="py-1 text-sm text-black/60 hover:text-black hover:underline"
                >
                  Continue shopping
                </button>
              </div>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
