// Parsing and validating product create/PATCH bodies (task A2). Everything here throws ApiError(400/409).
// Database-backed checks (category, option ids, SKU clashes) take a Queryable so they run inside the write transaction.
import type { Queryable } from "@/server/db";
import { ApiError, isUuid, slugify, str } from "@/server/http";

export const MAX_VARIANTS = 100;
export const MAX_GALLERY_IMAGES = 20;
export const MAX_PRICE = 10_000_000;
export const MAX_QUANTITY = 1_000_000;
export const MAX_SKU_LENGTH = 32;
const MAX_DESCRIPTION = 200_000;
const MAX_IMAGE_PATH = 500;
const SKU_RE = /^[A-Za-z0-9_-]+$/;

export const SLUG_TAKEN = "A product with this slug already exists.";
export const skuTaken = (sku: string) => `SKU "${sku}" is already used by another product.`;

/** Slugs that would be shadowed by a fixed route under /user-app/products/. */
const RESERVED_SLUGS = new Set(["feature-categories", "category", "similar"]);

export type DiscountType = "fixed" | "percentage";

export type VariantInput = {
  sku: string;
  price: number;
  discountType: DiscountType;
  discountValue: number;
  salePrice: number;
  isInventory: boolean;
  quantity: number;
  image: string | null;
  attributes: { attributeId: string; attributeValueId: string }[];
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** The selling price a discount produces; `discountValue` must already be validated against `price`. */
export function salePriceFor(price: number, type: DiscountType, value: number): number {
  return round2(type === "percentage" ? price * (1 - value / 100) : price - value);
}

/** A finite number from a JSON number or numeric string; anything else -> 400 with `message`. */
function toNumber(value: unknown, message: string): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) throw new ApiError(message, 400);
  return n;
}

/** A strict boolean (`true`/`false`), or undefined when absent. */
export function optionalBoolean(o: Record<string, unknown>, key: string, label: string): boolean | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "boolean") throw new ApiError(`${label} must be true or false.`, 400);
  return v;
}

export function parseName(o: Record<string, unknown>, required: boolean): string | undefined {
  return str(o, "name", { required, max: 150, label: "name" });
}

export function parseSlug(o: Record<string, unknown>, required: boolean): string | undefined {
  const raw = str(o, "slug", { required, max: 200, label: "slug" });
  if (raw === undefined) return undefined;
  const slug = slugify(raw);
  if (!slug) throw new ApiError("Slug must contain letters or numbers.", 400);
  if (RESERVED_SLUGS.has(slug)) throw new ApiError(`"${slug}" is reserved. Choose another slug.`, 400);
  return slug;
}

export function parseCategoryId(o: Record<string, unknown>, required: boolean): number | undefined {
  const raw = o.categoryId;
  if (raw === undefined || raw === null || raw === "") {
    if (required) throw new ApiError("Choose a valid category.", 400);
    return undefined;
  }
  const n = typeof raw === "string" && /^\d+$/.test(raw.trim()) ? Number(raw) : raw;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 2_147_483_647) throw new ApiError("Choose a valid category.", 400);
  return n;
}

export async function assertCategoryExists(q: Queryable, id: number): Promise<void> {
  const rows = await q.query("SELECT 1 FROM categories WHERE id = $1", [id]);
  if (rows.length === 0) throw new ApiError("Choose a valid category.", 400);
}

/** Optional text (description, ...): "" and null clear it (-> null); undefined = not sent. */
export function parseText(o: Record<string, unknown>, key: string, max: number, label: string): string | null | undefined {
  if (!(key in o) || o[key] === undefined) return undefined;
  if (o[key] === null) return null;
  return str(o, key, { max, label }) || null;
}

export function parseDescription(o: Record<string, unknown>): string | null | undefined {
  return parseText(o, "description", MAX_DESCRIPTION, "description");
}

/** `galleryImages`: array of non-empty strings (blanks dropped, max 20); undefined = not sent. */
export function parseGallery(o: Record<string, unknown>): string[] | undefined {
  const raw = o.galleryImages;
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new ApiError("Gallery images must be a list of image paths.", 400);
  const images: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") throw new ApiError("Gallery images must be a list of image paths.", 400);
    const path = item.trim();
    if (!path) continue;
    if (path.length > MAX_IMAGE_PATH) throw new ApiError("An image path is too long.", 400);
    images.push(path);
  }
  if (images.length > MAX_GALLERY_IMAGES) throw new ApiError(`A product can have at most ${MAX_GALLERY_IMAGES} images.`, 400);
  return images;
}

/** `thumbnailImage`: "" or null clear it; undefined = not sent. */
export function parseThumbnail(o: Record<string, unknown>): string | null | undefined {
  return parseText(o, "thumbnailImage", MAX_IMAGE_PATH, "thumbnail image");
}

function parseVariant(raw: unknown, n: number, total: number): VariantInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ApiError(`Variant ${n} is invalid.`, 400);
  const o = raw as Record<string, unknown>;
  const pre = total > 1 ? `Variant ${n}: ` : "";

  const skuLabel = total > 1 ? `Variant ${n} SKU` : "SKU";
  const sku = str(o, "sku", { required: true, max: MAX_SKU_LENGTH, label: skuLabel })!;
  if (!SKU_RE.test(sku)) {
    throw new ApiError(`${skuLabel} "${sku}" can only contain letters, numbers, hyphens and underscores.`, 400);
  }

  if (o.price === undefined || o.price === null || o.price === "") throw new ApiError(`${pre}Price is required.`, 400);
  const price = round2(toNumber(o.price, `${pre}Price must be a number.`));
  if (price < 0 || price > MAX_PRICE) throw new ApiError(`${pre}Price must be between 0 and ${MAX_PRICE.toLocaleString("en-US")}.`, 400);

  let discountType: DiscountType = "fixed";
  if (o.discountType !== undefined && o.discountType !== null) {
    if (o.discountType !== "fixed" && o.discountType !== "percentage") {
      throw new ApiError(`${pre}Discount type must be "fixed" or "percentage".`, 400);
    }
    discountType = o.discountType;
  }
  const discountValue =
    o.discountValue === undefined || o.discountValue === null || o.discountValue === ""
      ? 0
      : round2(toNumber(o.discountValue, `${pre}Discount must be a number.`));
  if (discountValue < 0) throw new ApiError(`${pre}Discount cannot be negative.`, 400);
  if (discountType === "percentage" && discountValue > 100) throw new ApiError(`${pre}A percentage discount cannot be more than 100.`, 400);
  if (discountType === "fixed" && discountValue > price) throw new ApiError(`${pre}The discount cannot be more than the price.`, 400);

  const isInventory = optionalBoolean(o, "isInventory", `${pre}Inventory tracking`) ?? true;

  let quantity = 0;
  if (o.quantity !== undefined && o.quantity !== null && o.quantity !== "") {
    const q = toNumber(o.quantity, `${pre}Quantity must be a whole number.`);
    if (!Number.isInteger(q) || q < 0 || q > MAX_QUANTITY) {
      throw new ApiError(`${pre}Quantity must be a whole number from 0 to ${MAX_QUANTITY.toLocaleString("en-US")}.`, 400);
    }
    quantity = q;
  }

  const image = parseText(o, "image", MAX_IMAGE_PATH, `${pre}Image`) ?? null;

  const attributes: VariantInput["attributes"] = [];
  if (o.attributes !== undefined && o.attributes !== null) {
    if (!Array.isArray(o.attributes)) throw new ApiError(`${pre}Attributes must be a list.`, 400);
    for (const pair of o.attributes) {
      if (!pair || typeof pair !== "object" || Array.isArray(pair)) throw new ApiError(`${pre}An option is invalid.`, 400);
      const { attributeId, attributeValueId } = pair as Record<string, unknown>;
      if (!isUuid(attributeId) || !isUuid(attributeValueId)) throw new ApiError(`${pre}An option or value is invalid.`, 400);
      attributes.push({ attributeId, attributeValueId });
    }
  }

  return { sku, price, discountType, discountValue, salePrice: salePriceFor(price, discountType, discountValue), isInventory, quantity, image, attributes };
}

/** Parses the `variants` array (1..100 entries). Shape rules that depend on `isAttributes` live in `checkVariantShape`. */
export function parseVariants(raw: unknown): VariantInput[] {
  if (!Array.isArray(raw)) throw new ApiError("The product needs at least one variant.", 400);
  if (raw.length < 1) throw new ApiError("The product needs at least one variant.", 400);
  if (raw.length > MAX_VARIANTS) throw new ApiError(`A product can have at most ${MAX_VARIANTS} variants.`, 400);
  return raw.map((v, i) => parseVariant(v, i + 1, raw.length));
}

/** Variant structure checks that need no database: SKU clashes in the payload, option shape per `isAttributes`. */
export function checkVariantShape(isAttributes: boolean, variants: { sku: string; attributes: VariantInput["attributes"] }[]): void {
  const seenSkus = new Set<string>();
  for (const v of variants) {
    const key = v.sku.toLowerCase();
    if (seenSkus.has(key)) throw new ApiError(`SKU "${v.sku}" is used by more than one variant.`, 409);
    seenSkus.add(key);
  }

  if (!isAttributes) {
    if (variants.length !== 1) throw new ApiError("A product without options must have exactly one variant.", 400);
    if (variants[0].attributes.length > 0) {
      throw new ApiError("A product without options cannot have variant options. Turn on options for this product first.", 400);
    }
    return;
  }

  const combos = new Map<string, number>();
  variants.forEach((v, i) => {
    const n = i + 1;
    if (v.attributes.length === 0) throw new ApiError(`Variant ${n} needs at least one option (e.g. Colour).`, 400);
    const attributeIds = new Set(v.attributes.map((a) => a.attributeId));
    if (attributeIds.size !== v.attributes.length) throw new ApiError(`Variant ${n} uses the same option more than once.`, 400);
    const combo = v.attributes
      .map((a) => `${a.attributeId}:${a.attributeValueId}`)
      .sort()
      .join("|");
    const first = combos.get(combo);
    if (first !== undefined) throw new ApiError(`Variants ${first} and ${n} have the same options. Each variant needs a different combination.`, 400);
    combos.set(combo, n);
  });
}

/** Every option and value id must exist, and each value must belong to the option it is paired with. */
export async function assertAttributesExist(q: Queryable, variants: { attributes: VariantInput["attributes"] }[]): Promise<void> {
  const attributeIds = new Set<string>();
  const valueIds = new Set<string>();
  for (const v of variants) {
    for (const a of v.attributes) {
      attributeIds.add(a.attributeId);
      valueIds.add(a.attributeValueId);
    }
  }
  if (valueIds.size === 0) return;
  const attrs = await q.query<{ id: string }>("SELECT id FROM attributes WHERE id = ANY($1::uuid[])", [[...attributeIds]]);
  if (attrs.length !== attributeIds.size) throw new ApiError("One of the selected options no longer exists. Reload the page and try again.", 400);
  const values = await q.query<{ id: string; attributeId: string }>(
    'SELECT id, attribute_id AS "attributeId" FROM attribute_values WHERE id = ANY($1::uuid[])',
    [[...valueIds]]
  );
  const owner = new Map(values.map((v) => [v.id, v.attributeId]));
  for (const v of variants) {
    for (const a of v.attributes) {
      const ownerId = owner.get(a.attributeValueId);
      if (ownerId === undefined) throw new ApiError("One of the selected values no longer exists. Reload the page and try again.", 400);
      if (ownerId !== a.attributeId) throw new ApiError("A selected value does not belong to its option.", 400);
    }
  }
}

/** A SKU used by a variant of another product (case-insensitive) -> 409. `productId` null = a new product. */
export async function assertSkusFree(q: Queryable, skus: string[], productId: string | null): Promise<void> {
  if (skus.length === 0) return;
  const taken = await q.query<{ sku: string }>(
    `SELECT sku FROM product_variants WHERE lower(sku) = ANY($1::text[]) AND ($2::uuid IS NULL OR product_id <> $2::uuid) LIMIT 1`,
    [skus.map((s) => s.toLowerCase()), productId]
  );
  if (taken.length > 0) {
    const clash = skus.find((s) => s.toLowerCase() === taken[0].sku.toLowerCase()) ?? taken[0].sku;
    throw new ApiError(skuTaken(clash), 409);
  }
}

export async function assertSlugFree(q: Queryable, slug: string, productId: string | null): Promise<void> {
  const rows = await q.query(
    "SELECT 1 FROM products WHERE lower(slug) = lower($1) AND ($2::uuid IS NULL OR id <> $2::uuid) LIMIT 1",
    [slug, productId]
  );
  if (rows.length > 0) throw new ApiError(SLUG_TAKEN, 409);
}
