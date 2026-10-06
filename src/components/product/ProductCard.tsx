"use client";

import Link from "next/link";
import { useState } from "react";
import { Heart, ShoppingBag, Check } from "lucide-react";
import { Product } from "@/lib/types";
import { isProductAvailable, productDiscountPercent } from "@/lib/repository-client";
import { Price } from "@/components/ui/Price";
import { SafeImage } from "@/components/ui/SafeImage";
import { useCartDrawer } from "@/lib/store/cart-drawer";
import { useCartStore } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/hooks/useMounted";
import { QuickAddDialog } from "@/components/product/QuickAddDialog";

export function ProductCard({ product }: { product: Product }) {
  const available = isProductAvailable(product);
  const discount = productDiscountPercent(product);
  const hasVariants = product.variants.length > 0;
  const mounted = useMounted();

  const addLine = useCartStore((s) => s.addLine);
  const openCart = useCartDrawer((s) => s.setOpen);
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const inWishlist = useWishlistStore((s) => s.has(product.id));
  const [added, setAdded] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  function handleAddToCart() {
    if (!available) return;
    if (hasVariants) {
      setQuickAddOpen(true);
      return;
    }
    addLine({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      variantId: product.defaultVariantId ?? null,
      variantName: null,
      sku: product.defaultVariantSku ?? null,
      image: product.images[0] ?? "/placeholder-fallback.svg",
      unitPrice: product.price,
      quantity: 1,
      maxStock: product.stock,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
    openCart(true);
  }

  function handleWishlist(e: React.MouseEvent) {
    e.preventDefault();
    toggleWishlist({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      image: product.images[0] ?? "/placeholder-fallback.svg",
      price: product.price,
    });
  }

  return (
    <div className="group relative surface surface-interactive rounded-2xl overflow-hidden">
      <Link href={`/products/${product.slug}`} className="block">
        <div className="relative aspect-[3/4] bg-cream overflow-hidden">
          <SafeImage
            src={product.images[0] ?? "/placeholder-fallback.svg"}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover object-top group-hover:scale-105 transition-transform duration-300"
          />
          {discount && (
            <span className="absolute top-2 left-2 bg-brand text-white text-xs font-semibold px-2 py-1 rounded-full">
              -{discount}%
            </span>
          )}
          {!available && (
            <span className="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-sm font-medium">
              Out of Stock
            </span>
          )}
        </div>
      </Link>
      <button
        onClick={handleWishlist}
        aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
        aria-pressed={mounted && inWishlist}
        className="absolute top-2 right-2 bg-white/90 backdrop-blur rounded-full p-2 shadow-md hover:bg-white hover:scale-110 active:scale-95 transition-all focus-ring"
      >
        <Heart size={18} className={mounted && inWishlist ? "fill-brand text-brand" : "text-black/60"} />
      </button>

      <div className="p-3.5 flex flex-col gap-1.5">
        <Link href={`/products/${product.slug}`} className="font-medium text-sm line-clamp-2 hover:text-brand">
          {product.name}
        </Link>
        <div className="flex items-center gap-2">
          <Price amountBdt={product.price} className="font-display font-semibold text-brand" />
          {product.compareAtPrice && (
            <span className="text-xs text-black/40 line-through">
              <Price amountBdt={product.compareAtPrice} />
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={!available}
          aria-haspopup={hasVariants ? "dialog" : undefined}
          className="mt-1 w-full flex items-center justify-center gap-1.5 text-sm font-medium bg-brand text-white rounded-full py-2 hover:bg-brand-dark active:scale-[0.97] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
        >
          {added ? (
            <>
              <Check size={16} /> Added
            </>
          ) : (
            <>
              <ShoppingBag size={16} /> Add to Cart
            </>
          )}
        </button>
      </div>
      {quickAddOpen && <QuickAddDialog product={product} onClose={() => setQuickAddOpen(false)} />}
    </div>
  );
}
