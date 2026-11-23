"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import { getProductById, listAdminProducts, productSkus } from "@/lib/repository";
import {
  isValidSku,
  originalVariants,
  SKU_RULE,
  type ProductCreatePayload,
  type ProductPatch,
  type VariantSpec,
} from "@/lib/product-payload";

export type ActionResult = { ok: boolean; error?: string };

function errorMessage(err: unknown, fallback: string): string {
  return actionError(err, fallback);
}

function toBackendVariant(v: VariantSpec) {
  // Backend model: `price` is the regular (pre-discount) price, sale price = price - discount.
  // Without a regular price the selling price is used, i.e. a discount of 0.
  const regular = v.compareAtPrice > 0 ? v.compareAtPrice : v.price;
  return {
    sku: v.sku,
    price: regular,
    discountType: "fixed",
    discountValue: Number((regular - v.price).toFixed(2)),
    isInventory: true,
    quantity: Math.max(0, Math.floor(v.stock) || 0),
    ...(v.image ? { image: v.image } : {}),
    ...(v.options.length ? { attributes: v.options } : {}),
  };
}

// The selling price is required; the regular price is optional but cannot be lower than it (equal = no discount).
function validateVariants(variants: VariantSpec[]): string | null {
  for (const v of variants) {
    const who = v.sku || "Product";
    if (!(v.price > 0)) return `${who}: the selling price must be greater than 0.`;
    if (v.compareAtPrice > 0 && v.compareAtPrice < v.price) {
      return `${who}: the regular price cannot be lower than the selling price.`;
    }
  }
  return null;
}

const normalizeSku = (sku: string) => sku.trim().toUpperCase();

/** SKUs of other products (`taken`: must stay unique across the catalogue) and of this product (`own`). */
async function skusInUse(productId?: string): Promise<{ taken: Set<string>; own: Set<string> }> {
  const products = await listAdminProducts();
  const taken = new Set<string>();
  const own = new Set<string>();
  for (const p of products) {
    for (const sku of productSkus(p)) (p.id === productId ? own : taken).add(normalizeSku(sku));
  }
  return { taken, own };
}

function randomSkuCode(taken: Set<string>): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!taken.has(code)) return code;
  }
  throw new Error("Could not find a free 4-digit SKU code. Enter one by hand.");
}

/** Checks typed SKUs (format and clashes) and gives every empty SKU a free random 4-digit code. */
async function assignSkus(variants: VariantSpec[], productId?: string): Promise<VariantSpec[] | string> {
  const { taken, own: existing } = await skusInUse(productId);
  const own = new Set<string>();
  for (const v of variants) {
    const sku = normalizeSku(v.sku);
    if (!sku) continue;
    // The product's current SKUs may be older, longer ones; only new or changed SKUs must follow the rule.
    if (!existing.has(sku) && !isValidSku(v.sku.trim())) return `${v.sku.trim()}: ${SKU_RULE}`;
    if (taken.has(sku)) return `SKU ${sku} is already used by another product.`;
    if (own.has(sku)) return `SKU ${sku} is used by more than one variant.`;
    own.add(sku);
  }
  const all = new Set([...taken, ...own]);
  return variants.map((v) => {
    if (v.sku.trim()) return { ...v, sku: v.sku.trim() };
    const code = randomSkuCode(all);
    all.add(code);
    return { ...v, sku: code };
  });
}


export async function createProductAction(payload: ProductCreatePayload): Promise<ActionResult> {
  const categoryId = Number(payload.categoryId);
  if (!payload.name.trim() || !payload.slug.trim() || !Number.isInteger(categoryId)) {
    return { ok: false, error: "Name, slug, and category are required." };
  }
  const priceError = validateVariants(payload.variants);
  if (priceError) return { ok: false, error: priceError };
  if (payload.variants.length === 0) return { ok: false, error: "The product needs at least one variant." };

  const images = payload.images.filter(Boolean);
  try {
    const variants = await assignSkus(payload.variants);
    if (typeof variants === "string") return { ok: false, error: variants };
    await adminApi("/admin-app/products", {
      method: "POST",
      body: {
        name: payload.name.trim(),
        slug: payload.slug.trim(),
        categoryId,
        description: payload.description.trim(),
        ...(images.length ? { thumbnailImage: images[0], galleryImages: images } : {}),
        isAttributes: payload.hasOptions,
        isActive: true,
        variants: variants.map(toBackendVariant),
      },
    });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to create product.") };
  }
  revalidateStorefront();
  return { ok: true };
}

/** PATCH with only the changed fields. Sends nothing when the patch is empty. */
export async function updateProductAction(id: string, patch: ProductPatch): Promise<ActionResult> {
  const body: Record<string, unknown> = {};

  if (patch.name !== undefined) {
    if (!patch.name.trim()) return { ok: false, error: "Product name is required." };
    body.name = patch.name.trim();
  }
  if (patch.slug !== undefined) {
    if (!patch.slug.trim()) return { ok: false, error: "Slug is required." };
    body.slug = patch.slug.trim();
  }
  if (patch.categoryId !== undefined) {
    const categoryId = Number(patch.categoryId);
    if (!Number.isInteger(categoryId)) return { ok: false, error: "Choose a valid category." };
    body.categoryId = categoryId;
  }
  if (patch.description !== undefined) body.description = patch.description.trim();
  if (patch.images !== undefined) {
    const images = patch.images.filter(Boolean);
    body.thumbnailImage = images[0] ?? "";
    body.galleryImages = images;
  }
  if (patch.isAttributes !== undefined) body.isAttributes = patch.isAttributes;
  if (patch.variants !== undefined) {
    const priceError = validateVariants(patch.variants);
    if (priceError) return { ok: false, error: priceError };
  }

  if (Object.keys(body).length === 0 && patch.variants === undefined) return { ok: true }; // nothing changed

  try {
    if (patch.variants !== undefined) {
      const variants = await assignSkus(patch.variants, id);
      if (typeof variants === "string") return { ok: false, error: variants };
      body.variants = variants.map(toBackendVariant);
    }
    await adminApi(`/admin-app/products/${encodeURIComponent(id)}`, { method: "PATCH", body });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to update product.") };
  }
  revalidateStorefront();
  return { ok: true };
}

/** Stock-only update (the products list's "Stock" pop-up): `stocks` maps a variant SKU to its new quantity. */
export async function updateProductStockAction(productId: string, stocks: Record<string, number>): Promise<ActionResult> {
  if (Object.values(stocks).some((n) => !Number.isInteger(n) || n < 0 || n > 1_000_000)) {
    return { ok: false, error: "Stock must be a whole number, 0 or more." };
  }
  try {
    const product = await getProductById(productId);
    if (!product) return { ok: false, error: "This product no longer exists." };
    const skus = new Set(originalVariants(product).map((v) => v.sku.toLowerCase()));
    const items = Object.entries(stocks)
      .filter(([sku]) => sku && skus.has(sku.toLowerCase()))
      .map(([sku, quantity]) => ({ sku, mode: "set" as const, quantity }));
    if (items.length === 0) return { ok: false, error: "This product has a variant without a SKU. Edit the product to set one." };
    // Through the inventory API so the change lands in the stock history with a reason and the admin's name.
    await adminApi("/admin-app/inventory/adjust", { method: "POST", body: { reason: "stock_count", items } });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to update stock.") };
  }
  revalidateStorefront();
  return { ok: true };
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  try {
    await adminApi(`/admin-app/products/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to delete product.") };
  }
  revalidateStorefront();
  return { ok: true };
}
