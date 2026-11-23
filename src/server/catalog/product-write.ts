// Writing products: create, partial update (variants synced by SKU) and delete. Every write is one transaction.
import { tx, type Queryable } from "@/server/db";
import { ApiError, bodyObject, pgErrorCode } from "@/server/http";
import { getProductById, type ProductJson } from "@/server/catalog/product-json";
import { setStockContext } from "@/server/inventory/stock-context";
import {
  assertAttributesExist,
  assertCategoryExists,
  assertSkusFree,
  assertSlugFree,
  checkVariantShape,
  optionalBoolean,
  parseCategoryId,
  parseDescription,
  parseGallery,
  parseName,
  parseSlug,
  parseText,
  parseThumbnail,
  parseVariants,
  skuTaken,
  SLUG_TAKEN,
  type VariantInput,
} from "@/server/catalog/product-input";

/** A unique violation on the slug/SKU indexes (a concurrent write won the race) as a readable 409. */
function conflictFromDb(err: unknown): never {
  if (pgErrorCode(err) === "23505") {
    const constraint = (err as { constraint?: string }).constraint ?? "";
    const detail = (err as { detail?: string }).detail ?? "";
    if (constraint === "products_slug_key") throw new ApiError(SLUG_TAKEN, 409);
    if (constraint === "product_variants_sku_key") {
      const sku = /\(lower\(sku\)\)=\(([^)]*)\)/.exec(detail)?.[1];
      throw new ApiError(sku ? skuTaken(sku) : "A SKU is already used by another product.", 409);
    }
  }
  throw err;
}

/** Inserts variants (and their option pairs) for a product; `positions[i]` is the display position of `variants[i]`. */
async function insertVariants(q: Queryable, productId: string, variants: VariantInput[], positions: number[]): Promise<void> {
  if (variants.length === 0) return;
  const rows = await q.query<{ id: string; skuKey: string }>(
    `INSERT INTO product_variants (product_id, sku, price, discount_type, discount_value, sale_price, is_inventory, quantity, image, position)
     SELECT $1::uuid, * FROM unnest($2::text[], $3::numeric[], $4::text[], $5::numeric[], $6::numeric[], $7::boolean[], $8::int[], $9::text[], $10::int[])
     RETURNING id, lower(sku) AS "skuKey"`,
    [
      productId,
      variants.map((v) => v.sku),
      variants.map((v) => v.price),
      variants.map((v) => v.discountType),
      variants.map((v) => v.discountValue),
      variants.map((v) => v.salePrice),
      variants.map((v) => v.isInventory),
      variants.map((v) => v.quantity),
      variants.map((v) => v.image),
      positions,
    ]
  );
  const idBySku = new Map(rows.map((r) => [r.skuKey, r.id]));
  await insertAttributePairs(q, variants.map((v) => ({ variantId: idBySku.get(v.sku.toLowerCase())!, attributes: v.attributes })));
}

async function insertAttributePairs(q: Queryable, items: { variantId: string; attributes: VariantInput["attributes"] }[]): Promise<void> {
  const variantIds: string[] = [];
  const attributeIds: string[] = [];
  const valueIds: string[] = [];
  for (const item of items) {
    for (const a of item.attributes) {
      variantIds.push(item.variantId);
      attributeIds.push(a.attributeId);
      valueIds.push(a.attributeValueId);
    }
  }
  if (variantIds.length === 0) return;
  await q.query(
    `INSERT INTO product_variant_attributes (variant_id, attribute_id, attribute_value_id)
     SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::uuid[])`,
    [variantIds, attributeIds, valueIds]
  );
}

// Lock order (shared with checkout, see orders module): the product row first, then its variants. updateProduct takes the
// product lock before syncVariants touches any variant row, and deleteProduct locks the product before the cascade.

/** Makes the product's variants equal `variants`: matching SKUs (case-insensitive) are updated, new ones inserted, missing ones deleted. */
async function syncVariants(q: Queryable, productId: string, variants: VariantInput[]): Promise<void> {
  const existing = await q.query<{ id: string; skuKey: string }>(
    'SELECT id, lower(sku) AS "skuKey" FROM product_variants WHERE product_id = $1 ORDER BY id FOR UPDATE',
    [productId]
  );
  const idBySku = new Map(existing.map((e) => [e.skuKey, e.id]));
  const wanted = new Set(variants.map((v) => v.sku.toLowerCase()));

  const removed = existing.filter((e) => !wanted.has(e.skuKey)).map((e) => e.id);
  if (removed.length > 0) await q.query("DELETE FROM product_variants WHERE id = ANY($1::uuid[])", [removed]);

  const updates: { id: string; v: VariantInput; position: number }[] = [];
  const inserts: { v: VariantInput; position: number }[] = [];
  variants.forEach((v, position) => {
    const id = idBySku.get(v.sku.toLowerCase());
    if (id) updates.push({ id, v, position });
    else inserts.push({ v, position });
  });

  if (updates.length > 0) {
    await q.query(
      `UPDATE product_variants pv
          SET sku = u.sku, price = u.price, discount_type = u.discount_type, discount_value = u.discount_value,
              sale_price = u.sale_price, is_inventory = u.is_inventory, quantity = u.quantity, image = u.image,
              position = u.position, updated_at = now()
         FROM unnest($1::uuid[], $2::text[], $3::numeric[], $4::text[], $5::numeric[], $6::numeric[], $7::boolean[], $8::int[], $9::text[], $10::int[])
              AS u(id, sku, price, discount_type, discount_value, sale_price, is_inventory, quantity, image, position)
        WHERE pv.id = u.id`,
      [
        updates.map((u) => u.id),
        updates.map((u) => u.v.sku),
        updates.map((u) => u.v.price),
        updates.map((u) => u.v.discountType),
        updates.map((u) => u.v.discountValue),
        updates.map((u) => u.v.salePrice),
        updates.map((u) => u.v.isInventory),
        updates.map((u) => u.v.quantity),
        updates.map((u) => u.v.image),
        updates.map((u) => u.position),
      ]
    );
    // Option pairs are replaced wholesale for the variants that stay.
    await q.query("DELETE FROM product_variant_attributes WHERE variant_id = ANY($1::uuid[])", [updates.map((u) => u.id)]);
    await insertAttributePairs(q, updates.map((u) => ({ variantId: u.id, attributes: u.v.attributes })));
  }

  await insertVariants(q, productId, inserts.map((i) => i.v), inserts.map((i) => i.position));
}

/** Who made the change, for the stock history (see src/server/inventory/stock-context.ts). */
export type WriteAudit = { adminId?: string | null };

export async function createProduct(rawBody: unknown, audit: WriteAudit = {}): Promise<ProductJson> {
  const body = bodyObject(rawBody);
  const name = parseName(body, true)!;
  const slug = parseSlug(body, true)!;
  const categoryId = parseCategoryId(body, true)!;
  const description = parseDescription(body) ?? null;
  const shortDescription = parseText(body, "shortDescription", 500, "short description") ?? null;
  const isAttributes = optionalBoolean(body, "isAttributes", "isAttributes") ?? false;
  const isActive = optionalBoolean(body, "isActive", "isActive") ?? true;
  const gallery = parseGallery(body) ?? [];
  const thumbnail = parseThumbnail(body) ?? gallery[0] ?? null;
  const variants = parseVariants(body.variants);
  checkVariantShape(isAttributes, variants);

  try {
    return await tx(async (q) => {
      await assertCategoryExists(q, categoryId);
      await assertSlugFree(q, slug, null);
      await assertAttributesExist(q, variants);
      await assertSkusFree(q, variants.map((v) => v.sku), null);
      await setStockContext(q, { reason: "initial", reference: slug, adminId: audit.adminId });

      const [row] = await q.query<{ id: string }>(
        `INSERT INTO products (name, slug, category_id, thumbnail_image, gallery_images, short_description, description, is_attributes, is_active)
         VALUES ($1, $2, $3, $4, $5::text[], $6, $7, $8, $9) RETURNING id`,
        [name, slug, categoryId, thumbnail, gallery, shortDescription, description, isAttributes, isActive]
      );
      await insertVariants(q, row.id, variants, variants.map((_, i) => i));
      const created = await getProductById(q, row.id);
      if (!created) throw new ApiError("Something went wrong.", 500);
      return created;
    });
  } catch (err) {
    return conflictFromDb(err);
  }
}

/** Partial update. Returns null when the product does not exist. `variants`, when present, is the full desired list. */
export async function updateProduct(id: string, rawBody: unknown, audit: WriteAudit = {}): Promise<ProductJson | null> {
  const body = bodyObject(rawBody);
  const name = parseName(body, false);
  if (name === "") throw new ApiError("Name is required.", 400);
  const slug = parseSlug(body, false);
  const categoryId = parseCategoryId(body, false);
  const description = parseDescription(body);
  const shortDescription = parseText(body, "shortDescription", 500, "short description");
  const isAttributes = optionalBoolean(body, "isAttributes", "isAttributes");
  const isActive = optionalBoolean(body, "isActive", "isActive");
  const gallery = parseGallery(body);
  let thumbnail = parseThumbnail(body);
  if (thumbnail === undefined && gallery !== undefined) thumbnail = gallery[0] ?? null;
  const variants = body.variants === undefined || body.variants === null ? undefined : parseVariants(body.variants);

  try {
    return await tx(async (q) => {
      const current = await q.query<{ isAttributes: boolean }>('SELECT is_attributes AS "isAttributes" FROM products WHERE id = $1 FOR NO KEY UPDATE', [id]);
      if (current.length === 0) return null;
      const finalIsAttributes = isAttributes ?? current[0].isAttributes;

      if (categoryId !== undefined) await assertCategoryExists(q, categoryId);
      if (slug !== undefined) await assertSlugFree(q, slug, id);

      if (variants) {
        checkVariantShape(finalIsAttributes, variants);
        await assertAttributesExist(q, variants);
        await assertSkusFree(q, variants.map((v) => v.sku), id);
      } else if (isAttributes !== undefined && isAttributes !== current[0].isAttributes) {
        // Switching between "with options" and "without options" only works together with the matching variants.
        const stored = await q.query<{ n: number }>(
          `SELECT (SELECT count(*)::int FROM product_variant_attributes pva WHERE pva.variant_id = v.id) AS n
             FROM product_variants v WHERE v.product_id = $1`,
          [id]
        );
        const consistent = finalIsAttributes ? stored.length > 0 && stored.every((s) => s.n > 0) : stored.length === 1 && stored[0].n === 0;
        if (!consistent) {
          throw new ApiError("Send the variants together with the new option setting so the product stays consistent.", 400);
        }
      }

      const sets: string[] = [];
      const values: unknown[] = [id];
      const set = (column: string, value: unknown, cast = "") => {
        values.push(value);
        sets.push(`${column} = $${values.length}${cast}`);
      };
      if (name !== undefined) set("name", name);
      if (slug !== undefined) set("slug", slug);
      if (categoryId !== undefined) set("category_id", categoryId);
      if (description !== undefined) set("description", description);
      if (shortDescription !== undefined) set("short_description", shortDescription);
      if (isAttributes !== undefined) set("is_attributes", isAttributes);
      if (isActive !== undefined) set("is_active", isActive);
      if (thumbnail !== undefined) set("thumbnail_image", thumbnail);
      if (gallery !== undefined) set("gallery_images", gallery, "::text[]");
      await q.query(`UPDATE products SET ${sets.length > 0 ? `${sets.join(", ")}, ` : ""}updated_at = now() WHERE id = $1`, values);

      if (variants) {
        await setStockContext(q, { reason: "product_edit", adminId: audit.adminId });
        await syncVariants(q, id, variants);
      }
      return getProductById(q, id);
    });
  } catch (err) {
    return conflictFromDb(err);
  }
}

/** Deletes a product (variants cascade; order lines keep their snapshot). False when it does not exist. */
export async function deleteProduct(id: string): Promise<boolean> {
  return tx(async (q) => {
    // Lock order shared with checkout: the product row first, then its variants (the delete cascades to them).
    const locked = await q.query("SELECT id FROM products WHERE id = $1 FOR NO KEY UPDATE", [id]);
    if (locked.length === 0) return false;
    await q.query("DELETE FROM products WHERE id = $1", [id]);
    return true;
  });
}
