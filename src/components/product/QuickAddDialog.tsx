"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, ShoppingBag, X } from "lucide-react";
import { Product, ProductVariant } from "@/lib/types";
import { VariantSelector } from "@/components/product/VariantSelector";
import { QuantityInput } from "@/components/ui/QuantityInput";
import { Price } from "@/components/ui/Price";
import { SafeImage } from "@/components/ui/SafeImage";
import { useCartStore } from "@/lib/store/cart";
import { useCartDrawer } from "@/lib/store/cart-drawer";

/** Product card "Add to Cart" for products with options: pick the variant and quantity without leaving the list. */
export function QuickAddDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<ProductVariant | null>(
    product.variants.find((v) => v.stock > 0) ?? product.variants[0] ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const addLine = useCartStore((s) => s.addLine);
  const openCart = useCartDrawer((s) => s.setOpen);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    addButtonRef.current?.focus();
  }, []);

  const price = selected?.price ?? product.price;
  const compareAt = selected?.compareAtPrice ?? product.compareAtPrice;
  const image = selected?.image ?? product.images[0] ?? "/placeholder-fallback.svg";
  const inStock = !!selected && selected.stock > 0;

  function close() {
    ref.current?.close();
    onClose();
  }

  function handleAdd() {
    if (!selected || !inStock) return;
    addLine({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      variantId: selected.id,
      variantName: selected.attributes.map((a) => a.value).join(" / ") || selected.name,
      sku: selected.sku || null,
      image,
      unitPrice: price,
      quantity,
      maxStock: selected.stock,
    });
    close();
    openCart(true);
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`quick-add-${product.id}`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px] app-dialog"
    >
      <div className="flex flex-col gap-5 p-5">
        <div className="flex gap-4">
          <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-cream">
            <SafeImage src={image} alt={product.name} fill sizes="96px" className="object-cover object-top" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={`quick-add-${product.id}`} className="font-display font-semibold leading-snug line-clamp-2">
              {product.name}
            </h2>
            <div className="mt-1.5 flex items-center gap-2">
              <Price amountBdt={price} className="font-display font-semibold text-brand" />
              {compareAt && (
                <span className="text-xs text-black/40 line-through">
                  <Price amountBdt={compareAt} />
                </span>
              )}
            </div>
            <Link href={`/products/${product.slug}`} className="mt-1 inline-block text-xs text-black/50 hover:text-brand hover:underline">
              See full details
            </Link>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="-mr-1 -mt-1 self-start rounded-full p-2 hover:bg-sand focus-ring transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <VariantSelector
          variants={product.variants}
          selected={selected}
          onSelect={(v) => {
            setSelected(v);
            setQuantity(1);
          }}
        />

        {selected && !inStock && (
          <p className="text-sm font-medium text-red-600 flex items-center gap-1.5">
            <AlertCircle size={16} /> This option is out of stock.
          </p>
        )}

        <div>
          <span className="block text-sm font-medium mb-2">Quantity</span>
          <QuantityInput value={quantity} onChange={setQuantity} max={selected?.stock} />
        </div>

        <button
          ref={addButtonRef}
          type="button"
          onClick={handleAdd}
          disabled={!inStock}
          className="flex items-center justify-center gap-2 bg-brand text-white font-semibold rounded-full py-3 hover:bg-brand-dark active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ShoppingBag size={18} /> Add to Cart
        </button>
      </div>
    </dialog>
  );
}
