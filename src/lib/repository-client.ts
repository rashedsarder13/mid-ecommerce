import { Product } from "@/lib/types";

export function productDiscountPercent(product: Product): number | null {
  if (!product.compareAtPrice || product.compareAtPrice <= product.price) return null;
  return Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100);
}

/** Every SKU of a product (its variants', or the single default variant's). */
export function productSkus(p: Product): string[] {
  return (p.variants.length ? p.variants.map((v) => v.sku) : [p.defaultVariantSku ?? ""]).filter(Boolean);
}

export function isProductAvailable(product: Product): boolean {
  if (product.variants.length > 0) {
    return product.variants.some((v) => v.stock > 0);
  }
  return product.stock > 0;
}
