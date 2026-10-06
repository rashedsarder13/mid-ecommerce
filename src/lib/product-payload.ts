import { Product } from "@/lib/types";

export const SKU_MAX_LENGTH = 4;
export const SKU_RULE = `SKU can be up to ${SKU_MAX_LENGTH} letters or numbers.`;

/** New SKUs: 1–4 letters or digits. Older, longer SKUs stay valid as long as they are not edited. */
export const isValidSku = (sku: string) => new RegExp(`^[A-Za-z0-9]{1,${SKU_MAX_LENGTH}}$`).test(sku);

/** What a SKU field keeps from typed or pasted text: letters and digits only, upper-case, at most 4. */
export const sanitizeSkuInput = (raw: string) =>
  raw
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, SKU_MAX_LENGTH);

/** One backend variant, in the form the API wants (the regular price and the discount are sent as price + fixed discount). */
export type VariantSpec = {
  sku: string;
  /** Selling price (after discount). */
  price: number;
  /** Regular price before the discount; at least `price`. Equal to `price` means no discount. */
  compareAtPrice: number;
  stock: number;
  image?: string;
  /** Option + value picked from the Variants module. Empty for products without options. */
  options: { attributeId: string; attributeValueId: string }[];
};

export type ProductCreatePayload = {
  name: string;
  slug: string;
  categoryId: string;
  description: string;
  images: string[];
  hasOptions: boolean;
  variants: VariantSpec[];
};

/** Only the fields that changed; sent as the body of the PATCH request. */
export type ProductPatch = {
  name?: string;
  slug?: string;
  categoryId?: string;
  description?: string;
  images?: string[];
  isAttributes?: boolean;
  /** The backend syncs variants by SKU (missing ones are deleted), so when anything about them changes the full list is sent. */
  variants?: VariantSpec[];
};

/** What the form holds when saving. `sku` is the SKU of a product without options ("" = generate a code). */
export type ProductFormValues = ProductCreatePayload & { price: number; compareAtPrice: number; stock: number; sku: string };

const sig = (v: VariantSpec) =>
  JSON.stringify({
    sku: v.sku,
    price: v.price,
    compareAt: v.compareAtPrice,
    stock: v.stock,
    image: v.image ?? "",
    options: v.options.map((o) => `${o.attributeId}:${o.attributeValueId}`).sort(),
  });

/** The variants the product currently has on the backend, in the same shape the form produces. */
export function originalVariants(product: Product): VariantSpec[] {
  if (product.variants.length === 0) {
    return [
      {
        sku: product.defaultVariantSku ?? "",
        price: product.price,
        compareAtPrice: product.compareAtPrice ?? product.price,
        stock: product.stock,
        options: [],
      },
    ];
  }
  return product.variants.map((v) => ({
    sku: v.sku,
    price: v.price ?? product.price,
    compareAtPrice: v.compareAtPrice ?? v.price ?? product.price,
    stock: v.stock,
    image: v.image,
    options: v.attributes
      .filter((a) => a.attributeId && a.valueId)
      .map((a) => ({ attributeId: a.attributeId!, attributeValueId: a.valueId! })),
  }));
}

/** Compares the form against the product as loaded and keeps only what changed. */
export function computeProductPatch(product: Product, form: ProductFormValues): ProductPatch {
  const patch: ProductPatch = {};

  if (form.name.trim() !== product.name) patch.name = form.name.trim();
  if (form.slug.trim() !== product.slug) patch.slug = form.slug.trim();
  if (form.categoryId !== product.categoryId) patch.categoryId = form.categoryId;
  if (form.description.trim() !== (product.description ?? "").trim()) patch.description = form.description.trim();
  if (JSON.stringify(form.images) !== JSON.stringify(product.images)) patch.images = form.images;

  const hadOptions = product.variants.length > 0;
  if (form.hasOptions !== hadOptions) patch.isAttributes = form.hasOptions;

  // Simple products keep their default variant's SKU unless it was changed, so the variant is updated rather than replaced.
  const currentVariants: VariantSpec[] = form.hasOptions
    ? form.variants
    : [
        {
          sku: form.sku.trim(),
          price: form.price,
          compareAtPrice: form.compareAtPrice,
          stock: form.stock,
          options: [],
        },
      ];
  const before = originalVariants(product).map(sig).sort().join("|");
  const after = currentVariants.map(sig).sort().join("|");
  if (before !== after) patch.variants = currentVariants;

  return patch;
}
