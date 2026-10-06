"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Heart, ShoppingBag } from "lucide-react";
import { useCartStore, cartCount } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/hooks/useMounted";
import { useCartDrawer } from "@/lib/store/cart-drawer";

const TABS = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  { href: "/products", label: "Shop", icon: LayoutGrid, match: (p: string) => p.startsWith("/products") || p.startsWith("/categories") },
  { href: "/wishlist", label: "Wishlist", icon: Heart, match: (p: string) => p.startsWith("/wishlist") },
  { href: "/cart", label: "Cart", icon: ShoppingBag, match: (p: string) => p.startsWith("/cart") || p.startsWith("/checkout") },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const mounted = useMounted();
  const setCartOpen = useCartDrawer((s) => s.setOpen);
  const cartLines = useCartStore((s) => s.lines);
  const wishlistItems = useWishlistStore((s) => s.items);
  const cartQty = mounted ? cartCount(cartLines) : 0;
  const wishlistQty = mounted ? wishlistItems.length : 0;

  const isProductDetail = /^\/products\/[^/]+$/.test(pathname ?? "");
  if (pathname?.startsWith("/admin") || isProductDetail) return null;

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 surface !border-x-0 !border-b-0 pb-safe"
      aria-label="Primary"
    >
      <div className="grid grid-cols-4 h-[4.25rem]">
        {TABS.map((tab) => {
          const active = tab.match(pathname ?? "");
          const Icon = tab.icon;
          const badge = tab.href === "/wishlist" ? wishlistQty : tab.href === "/cart" ? cartQty : 0;
          const tabClass = "relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium";
          const inner = (
            <>
              <span
                className={`relative flex items-center justify-center h-7 w-9 rounded-full transition-colors ${
                  active ? "bg-brand/10 text-brand" : "text-black/45"
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.4 : 2} />
                {badge > 0 && (
                  <span className="absolute -top-1 -right-1 bg-brand text-white text-[9px] leading-none rounded-full min-w-[15px] h-[15px] flex items-center justify-center px-1">
                    {badge}
                  </span>
                )}
              </span>
              <span className={active ? "text-brand" : "text-black/45"}>{tab.label}</span>
            </>
          );
          // The cart tab opens the slide-in drawer instead of navigating.
          return tab.href === "/cart" ? (
            <button key={tab.href} type="button" onClick={() => setCartOpen(true)} className={tabClass} aria-label={`Open cart, ${cartQty} items`}>
              {inner}
            </button>
          ) : (
            <Link key={tab.href} href={tab.href} className={tabClass}>
              {inner}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
