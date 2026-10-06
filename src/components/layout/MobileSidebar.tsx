"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Heart, Search, ShoppingBag } from "lucide-react";
import { Category } from "@/lib/types";
import { useCartStore, cartCount } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/hooks/useMounted";
import { Logo } from "@/components/ui/Logo";
import { AnimatedMenuButton } from "@/components/ui/AnimatedMenuButton";
import { SafeImage } from "@/components/ui/SafeImage";
import { useCartDrawer } from "@/lib/store/cart-drawer";

export function MobileSidebar({
  open,
  onClose,
  categories,
  featuredCategories,
}: {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  featuredCategories: Category[];
}) {
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [search, setSearch] = useState("");
  const setCartOpen = useCartDrawer((s) => s.setOpen);
  const router = useRouter();
  const mounted = useMounted();

  const cartLines = useCartStore((s) => s.lines);
  const wishlistItems = useWishlistStore((s) => s.items);
  const cartQty = mounted ? cartCount(cartLines) : 0;
  const wishlistQty = mounted ? wishlistItems.length : 0;

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/products?search=${encodeURIComponent(q)}` : "/products");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 lg:hidden pointer-events-none" aria-hidden={!open} data-testid="mobile-sidebar" data-open={open}>
      <div
        className={`absolute inset-0 bg-ink/45 backdrop-blur-[2px] transition-opacity duration-300 ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0"
        }`}
        onClick={onClose}
      />
      <div
        className={`absolute left-0 top-0 bottom-0 w-[85vw] max-w-sm bg-cream shadow-2xl overflow-y-auto scrollbar-none transition-transform duration-300 ease-out flex flex-col ${
          open ? "translate-x-0 pointer-events-auto" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <Logo className="h-9" />
          <AnimatedMenuButton open onClick={onClose} label="menu" />
        </div>

        <form onSubmit={submitSearch} className="px-5 py-3">
          <div className="relative">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search yarn, tools, categories…"
              className="w-full rounded-full border border-sand bg-white px-4 py-2.5 pr-10 text-sm focus-ring focus:border-brand"
              aria-label="Search products"
            />
            <button type="submit" aria-label="Search" className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-brand hover:bg-sand">
              <Search size={18} />
            </button>
          </div>
        </form>

        <nav className="px-5 flex flex-col gap-1 text-[15px] font-medium">
          <Link href="/" onClick={onClose} className="px-3 py-2.5 rounded-xl hover:bg-sand transition-colors">
            Home
          </Link>
          <Link href="/products" onClick={onClose} className="px-3 py-2.5 rounded-xl hover:bg-sand transition-colors">
            Products
          </Link>

          <div>
            <button
              onClick={() => setCategoriesExpanded((e) => !e)}
              aria-expanded={categoriesExpanded}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-sand transition-colors"
            >
              Categories
              <ChevronDown size={16} className={`transition-transform duration-200 ${categoriesExpanded ? "rotate-180" : ""}`} />
            </button>
            <div
              className="grid transition-all duration-300 ease-out overflow-hidden"
              style={{ gridTemplateRows: categoriesExpanded ? "1fr" : "0fr" }}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="flex flex-col gap-1 pl-2 pb-1 pt-1">
                  {categories.map((c) => (
                    <Link
                      key={c.id}
                      href={`/categories/${c.slug}`}
                      onClick={onClose}
                      className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-sand transition-colors text-sm font-normal"
                    >
                      <span className="relative h-8 w-8 rounded-full overflow-hidden shrink-0 border border-sand">
                        <SafeImage src={c.image} alt="" fill sizes="32px" className="object-cover" />
                      </span>
                      {c.name}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {featuredCategories.length > 0 && (
            <>
              <span className="px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-black/40">Featured</span>
              {featuredCategories.map((c) => (
                <Link
                  key={c.id}
                  href={`/categories/${c.slug}`}
                  onClick={onClose}
                  className="px-3 py-2.5 rounded-xl hover:bg-sand transition-colors"
                >
                  {c.name}
                </Link>
              ))}
            </>
          )}
        </nav>

        <div className="px-5 py-5 mt-auto grid grid-cols-2 gap-3">
          <Link
            href="/wishlist"
            onClick={onClose}
            className="surface surface-interactive rounded-2xl p-4 flex flex-col items-center gap-1.5"
          >
            <span className="relative">
              <Heart size={22} className="text-brand" />
              {wishlistQty > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-brand text-white text-[10px] rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
                  {wishlistQty}
                </span>
              )}
            </span>
            <span className="text-sm font-medium">Wishlist</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              onClose();
              setCartOpen(true);
            }}
            className="surface surface-interactive rounded-2xl p-4 flex flex-col items-center gap-1.5"
          >
            <span className="relative">
              <ShoppingBag size={22} className="text-brand" />
              {cartQty > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-brand text-white text-[10px] rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
                  {cartQty}
                </span>
              )}
            </span>
            <span className="text-sm font-medium">Cart</span>
          </button>
        </div>
      </div>
    </div>
  );
}
