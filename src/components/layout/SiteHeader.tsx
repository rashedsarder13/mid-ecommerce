"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Heart, ShoppingBag, ChevronDown, Search, X } from "lucide-react";
import { Category } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useCartStore, cartCount } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/hooks/useMounted";
import { Logo } from "@/components/ui/Logo";
import { AnimatedMenuButton } from "@/components/ui/AnimatedMenuButton";
import { SearchPopover } from "@/components/layout/SearchPopover";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { useCartDrawer } from "@/lib/store/cart-drawer";
import { SafeImage } from "@/components/ui/SafeImage";
import { BRAND } from "@/lib/brand";

export function SiteHeader({
  categories,
  featuredCategories,
}: {
  categories: Category[];
  featuredCategories: Category[];
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileSearchValue, setMobileSearchValue] = useState("");
  const mounted = useMounted();
  const setCartOpen = useCartDrawer((s) => s.setOpen);
  const router = useRouter();
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  const cartLines = useCartStore((s) => s.lines);
  const wishlistItems = useWishlistStore((s) => s.items);
  const cartQty = mounted ? cartCount(cartLines) : 0;
  const wishlistQty = mounted ? wishlistItems.length : 0;

  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (mobileSearchOpen) mobileSearchInputRef.current?.focus();
  }, [mobileSearchOpen]);

  function submitMobileSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = mobileSearchValue.trim();
    router.push(q ? `/products?search=${encodeURIComponent(q)}` : "/products");
    setMobileSearchOpen(false);
  }

  return (
    <>
      <header className="sticky top-0 z-50 site-nav">
        {/* Mobile top bar: hamburger — centered logo — search toggle */}
        <div className="relative flex md:hidden items-center justify-between gap-2 px-4 py-3">
          <AnimatedMenuButton open={mobileOpen} onClick={() => setMobileOpen((o) => !o)} label="menu" />
          <Link href="/" className="absolute left-1/2 -translate-x-1/2" aria-label={`${BRAND.name} home`}>
            <Logo className="h-8" priority />
          </Link>
          <button
            onClick={() => setMobileSearchOpen((o) => !o)}
            aria-label={mobileSearchOpen ? "Close search" : "Search products"}
            aria-expanded={mobileSearchOpen}
            className="p-2 rounded-full hover:bg-sand focus-ring transition-colors"
          >
            {mobileSearchOpen ? <X size={20} /> : <Search size={20} />}
          </button>
        </div>

        {/* Mobile full-width search panel */}
        <div
          className="md:hidden grid transition-all duration-300 ease-out overflow-hidden"
          style={{ gridTemplateRows: mobileSearchOpen ? "1fr" : "0fr" }}
        >
          <div className="min-h-0 overflow-hidden">
            <form onSubmit={submitMobileSearch} className="px-4 pb-3">
              <div className="relative">
                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  value={mobileSearchValue}
                  onChange={(e) => setMobileSearchValue(e.target.value)}
                  placeholder="Search yarn, tools, categories…"
                  className="w-full rounded-full border border-sand bg-white px-4 py-2.5 pr-10 text-sm focus-ring focus:border-brand"
                  aria-label="Search products"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-brand hover:bg-sand"
                >
                  <Search size={18} />
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Desktop nav: logo left, menu centered, icons right */}
        <div className="hidden md:grid md:grid-cols-[1fr_auto_1fr] relative items-center gap-6 px-6 py-3">
          <Link href="/" className="flex items-center shrink-0 justify-self-start" aria-label={`${BRAND.name} home`}>
            <Logo className="h-11" priority />
          </Link>
          <nav className="flex items-center gap-1 text-sm font-medium justify-self-center">
            <Link href="/" className="px-3 py-2 rounded-full hover:bg-sand hover:text-brand transition-colors">
              Home
            </Link>
            <Link href="/products" className="px-3 py-2 rounded-full hover:bg-sand hover:text-brand transition-colors">
              Products
            </Link>
            {/* Not `relative`: the panel is positioned against the full-width header row so it can centre under it. */}
            <div
              onMouseEnter={() => {
                if (closeTimer.current) clearTimeout(closeTimer.current);
                setCategoriesOpen(true);
              }}
              onMouseLeave={() => {
                closeTimer.current = setTimeout(() => setCategoriesOpen(false), 150);
              }}
            >
              <button
                className="px-3 py-2 rounded-full hover:bg-sand hover:text-brand transition-colors flex items-center gap-1"
                onClick={() => setCategoriesOpen((o) => !o)}
                aria-expanded={categoriesOpen}
                aria-haspopup="menu"
              >
                Categories <ChevronDown size={14} />
              </button>
              {categoriesOpen && (
                <div
                  role="menu"
                  className="absolute left-1/2 top-full -translate-x-1/2 w-[min(56rem,calc(100vw-3rem))] animate-fade-up"
                  style={{ animationDuration: "0.18s" }}
                >
                  <div className="surface rounded-2xl p-3">
                    <div className="grid grid-cols-3 lg:grid-cols-4 gap-1 max-h-[65vh] overflow-y-auto">
                      {categories.map((c) => (
                        <Link
                          key={c.id}
                          href={`/categories/${c.slug}`}
                          role="menuitem"
                          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-sand hover:text-brand transition-colors"
                          onClick={() => setCategoriesOpen(false)}
                        >
                          <span className="relative size-9 shrink-0 overflow-hidden rounded-full bg-cream">
                            <SafeImage src={c.image} alt="" fill sizes="36px" className="object-cover" />
                          </span>
                          <span className="line-clamp-2">{c.name}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
            {featuredCategories.map((c) => (
              <Link key={c.id} href={`/categories/${c.slug}`} className="px-3 py-2 rounded-full hover:bg-sand hover:text-brand transition-colors">
                {c.name}
              </Link>
            ))}
          </nav>

          <div className="justify-self-end flex items-center gap-1 text-sm font-medium">
            <SearchPopover />
            <Link
              href="/wishlist"
              className="relative p-2 rounded-full hover:bg-sand focus-ring transition-colors"
              aria-label={`Wishlist, ${wishlistQty} items`}
            >
              <Heart size={20} />
              {wishlistQty > 0 && (
                <span className="absolute -top-1 -right-1 bg-brand text-white text-[10px] leading-none rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                  {wishlistQty}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative p-2 rounded-full hover:bg-sand focus-ring transition-colors"
              aria-label={`Open cart, ${cartQty} items`}
            >
              <ShoppingBag size={20} />
              {cartQty > 0 && (
                <span className="absolute -top-1 -right-1 bg-brand text-white text-[10px] leading-none rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                  {cartQty}
                </span>
              )}
            </button>
          </div>
        </div>

        <MobileSidebar
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          categories={categories}
          featuredCategories={featuredCategories}
        />
      </header>
    </>
  );
}
