"use client";

import Link from "next/link";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/hooks/useMounted";
import { SafeImage } from "@/components/ui/SafeImage";
import { Price } from "@/components/ui/Price";
import { EmptyState } from "@/components/ui/EmptyState";

export default function WishlistPage() {
  const items = useWishlistStore((s) => s.items);
  const remove = useWishlistStore((s) => s.remove);
  const mounted = useMounted();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-6 flex items-center gap-2">
        <Heart className="text-brand" /> My Wishlist
      </h1>

      {!mounted ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl skeleton" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Tap the heart icon on any product to save it here for later."
          action={
            <Link href="/products" className="bg-brand text-white rounded-full px-5 py-2.5 font-medium hover:bg-brand-dark">
              Browse Products
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {items.map((item) => (
            <div key={item.productId} className="bg-white rounded-2xl border border-sand overflow-hidden shadow-sm">
              <Link href={`/products/${item.productSlug}`} className="block relative aspect-[3/4] bg-cream">
                <SafeImage src={item.image} alt={item.name} fill sizes="25vw" className="object-cover object-top" />
              </Link>
              <div className="p-3.5 flex flex-col gap-2">
                <Link href={`/products/${item.productSlug}`} className="font-medium text-sm line-clamp-2 hover:text-brand">
                  {item.name}
                </Link>
                <Price amountBdt={item.price} className="font-display font-semibold text-brand" />
                <div className="flex gap-2">
                  <Link
                    href={`/products/${item.productSlug}`}
                    className="flex-1 flex items-center justify-center gap-1.5 text-sm font-medium bg-brand text-white rounded-full py-2 hover:bg-brand-dark transition-colors"
                  >
                    <ShoppingBag size={15} /> View
                  </Link>
                  <button
                    onClick={() => remove(item.productId)}
                    aria-label={`Remove ${item.name} from wishlist`}
                    className="p-2 rounded-full border border-sand hover:bg-sand transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
