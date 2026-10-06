"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, ShoppingBag, Zap, Check, AlertCircle } from "lucide-react";
import { Product, ProductVariant } from "@/lib/types";
import { productDiscountPercent } from "@/lib/repository-client";
import { ProductGallery } from "@/components/product/ProductGallery";
import { VariantSelector } from "@/components/product/VariantSelector";
import { RichDescription } from "@/components/common/RichDescription";
import { QuantityInput } from "@/components/ui/QuantityInput";
import { Price } from "@/components/ui/Price";
import { SkuLabel } from "@/components/ui/SkuText";
import { useCartDrawer } from "@/lib/store/cart-drawer";
import { useCartStore } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/hooks/useMounted";

export function ProductDetailClient({ product }: { product: Product }) {
  const hasVariants = product.variants.length > 0;
  // Preselect the first in-stock variant (or the first one when all are sold out) and show its photo.
  const initialVariant = product.variants.find((v) => v.stock > 0) ?? product.variants[0] ?? null;
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(initialVariant);
  const [activeImage, setActiveImage] = useState(
    initialVariant?.image ?? product.images[0] ?? "/placeholder-fallback.svg"
  );
  const [quantity, setQuantity] = useState(1);
  const [showVariantWarning, setShowVariantWarning] = useState(false);
  const [added, setAdded] = useState(false);
  const variantSectionRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const mounted = useMounted();
  const addLine = useCartStore((s) => s.addLine);
  const openCart = useCartDrawer((s) => s.setOpen);
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const inWishlist = useWishlistStore((s) => s.has(product.id));

  const currentPrice = selectedVariant?.price ?? product.price;
  const currentCompareAt = selectedVariant?.compareAtPrice ?? product.compareAtPrice;
  const currentSku = (hasVariants ? selectedVariant?.sku : product.defaultVariantSku) || null;
  const discount = useMemo(
    () => productDiscountPercent({ ...product, price: currentPrice, compareAtPrice: currentCompareAt }),
    [product, currentPrice, currentCompareAt]
  );

  const stock = hasVariants ? selectedVariant?.stock ?? null : product.stock;
  const isAvailable = stock === null ? null : stock > 0;

  function handleSelectVariant(variant: ProductVariant) {
    setSelectedVariant(variant);
    if (variant.image) setActiveImage(variant.image); // show the picked variant's own photo
    setShowVariantWarning(false);
    setQuantity(1);
  }

  function buildLine() {
    return {
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      variantId: selectedVariant?.id ?? product.defaultVariantId ?? null,
      variantName: selectedVariant?.attributes.map((a) => a.value).join(" / ") ?? null,
      sku: currentSku,
      image: selectedVariant?.image ?? product.images[0] ?? "/placeholder-fallback.svg",
      unitPrice: currentPrice,
      quantity,
      maxStock: stock ?? 0,
    };
  }

  function requireVariant(): boolean {
    if (hasVariants && !selectedVariant) {
      setShowVariantWarning(true);
      variantSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
  }

  function handleAddToCart() {
    if (!requireVariant()) return;
    if (!isAvailable) return;
    addLine(buildLine());
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
    openCart(true);
  }

  function handleBuyNow() {
    if (!requireVariant()) return;
    if (!isAvailable) return;
    addLine(buildLine());
    router.push("/checkout");
  }

  function handleWishlist() {
    toggleWishlist({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      image: product.images[0] ?? "/placeholder-fallback.svg",
      price: product.price,
    });
  }

  const wishlistOverlay = (
    <button
      onClick={handleWishlist}
      aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
      aria-pressed={mounted && inWishlist}
      className="absolute top-3 right-3 bg-white/90 backdrop-blur rounded-full p-2.5 shadow-md hover:bg-white hover:scale-110 active:scale-95 transition-all focus-ring"
    >
      <Heart size={19} className={mounted && inWishlist ? "fill-brand text-brand" : "text-black/60"} />
    </button>
  );

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <ProductGallery
          images={product.images}
          activeImage={activeImage}
          onSelect={setActiveImage}
          alt={product.name}
          overlay={wishlistOverlay}
        />

        <div className="flex flex-col gap-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-1">{product.name}</h1>
            <SkuLabel sku={currentSku} size="md" className="mb-3" />
            <div className="flex items-center gap-3">
              <Price amountBdt={currentPrice} className="font-display text-2xl font-semibold text-brand" />
              {currentCompareAt && (
                <span className="text-black/40 line-through">
                  <Price amountBdt={currentCompareAt} />
                </span>
              )}
              {discount && (
                <span className="bg-brand/10 text-brand text-xs font-semibold px-2 py-1 rounded-full">Save {discount}%</span>
              )}
            </div>
          </div>

          {isAvailable === false && (
            <p className="text-sm font-medium text-red-600 flex items-center gap-1.5">
              <AlertCircle size={16} /> {hasVariants ? "This variant is out of stock." : "Out of stock."}
            </p>
          )}

          <div ref={variantSectionRef}>
            {hasVariants && (
              <VariantSelector variants={product.variants} selected={selectedVariant} onSelect={handleSelectVariant} />
            )}
            {showVariantWarning && (
              <p className="text-sm font-medium text-red-600 flex items-center gap-1.5 mt-2" role="alert">
                <AlertCircle size={16} /> Please select an option before continuing.
              </p>
            )}
          </div>

          <div>
            <span className="block text-sm font-medium mb-2">Quantity</span>
            <QuantityInput value={quantity} onChange={setQuantity} max={stock ?? undefined} />
          </div>

          <div className="hidden lg:flex gap-3">
            <button
              onClick={handleAddToCart}
              disabled={isAvailable === false}
              className="flex-1 flex items-center justify-center gap-2 border-2 border-brand text-brand font-semibold rounded-full py-3 hover:bg-brand hover:text-white active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {added ? (
                <>
                  <Check size={18} /> Added to Cart
                </>
              ) : (
                <>
                  <ShoppingBag size={18} /> Add to Cart
                </>
              )}
            </button>
            <button
              onClick={handleBuyNow}
              disabled={isAvailable === false}
              className="flex-1 flex items-center justify-center gap-2 bg-brand text-white font-semibold rounded-full py-3 hover:bg-brand-dark active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Zap size={18} /> Buy Now
            </button>
          </div>

          <div className="border-t border-sand pt-5">
            <h2 className="font-display font-semibold mb-2">Description</h2>
            <RichDescription html={product.description} />
          </div>

          {product.specifications.length > 0 && (
            <div className="border-t border-sand pt-5">
              <h2 className="font-display font-semibold mb-3">Specifications</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {product.specifications.map((spec) => (
                  <div key={spec.label} className="flex justify-between border-b border-sand/70 py-1.5">
                    <dt className="text-black/50">{spec.label}</dt>
                    <dd className="font-medium text-right">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Mobile sticky purchase bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 surface !border-x-0 !border-b-0 fixed-bar-padding flex items-center gap-3">
        <div className="shrink-0 min-w-[64px]">
          <Price amountBdt={currentPrice} className="font-display text-base font-semibold text-brand block leading-tight" />
          <span className="block text-[11px] text-black/40 leading-tight mt-0.5 whitespace-nowrap">
            {isAvailable === false ? "Unavailable" : hasVariants && !selectedVariant ? "Select option" : "In stock"}
          </span>
        </div>
        <div className="flex items-center gap-2.5 flex-1">
          <button
            onClick={handleAddToCart}
            disabled={isAvailable === false}
            aria-label="Add to cart"
            className="flex-1 flex items-center justify-center gap-1.5 border-2 border-brand text-brand text-sm font-semibold rounded-full py-3 active:scale-[0.97] transition-all disabled:opacity-40"
          >
            {added ? <Check size={16} /> : <ShoppingBag size={16} />}
            {added ? "Added" : "Add"}
          </button>
          <button
            onClick={handleBuyNow}
            disabled={isAvailable === false}
            className="flex-1 flex items-center justify-center gap-1.5 bg-brand text-white text-sm font-semibold rounded-full py-3 active:scale-[0.97] transition-all disabled:opacity-40"
          >
            <Zap size={16} /> Buy Now
          </button>
        </div>
      </div>
    </>
  );
}
