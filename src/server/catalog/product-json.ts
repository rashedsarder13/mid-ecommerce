// Reading products: the JSON shapes the storefront and admin consume (BackendProduct / BackendVariant in
// src/lib/server/mappers.ts) and the queries that build them.
//
// A page of products is one query; the variants (with their option pairs) of the whole page are a second
// query keyed by `product_id = ANY(...)`, assembled in JS. There is no per-product round trip.
import type { Queryable } from "@/server/db";
import { ApiError } from "@/server/http";

export type VariantAttributeJson = {
  attribute: { id: string; name: string; slug: string };
  attributeValue: { id: string; value: string; slug: string };
};

export type VariantJson = {
  id: string;
  price: number;
  discountType: string;
  discountValue: number;
  salePrice: number;
  isInventory: boolean;
  quantity: number;
  sku: string;
  image: string | null;
  variantAttributes: VariantAttributeJson[];
};

export type ProductJson = {
  id: string;
  name: string;
  slug: string;
  thumbnailImage: string | null;
  galleryImages: string[];
  shortDescription: string | null;
  description: string | null;
  categoryId: number;
  isAttributes: boolean;
  isActive: boolean;
  soldCount: number;
  createdAt: string;
  variants: VariantJson[];
};

export type ProductRow = Omit<ProductJson, "variants">;

/** Column list producing a `ProductRow`; `alias` is the products table alias in the caller's query. */
export function productColumns(alias = "p"): string {
  return `${alias}.id, ${alias}.name, ${alias}.slug, ${alias}.thumbnail_image AS "thumbnailImage",
    ${alias}.gallery_images AS "galleryImages", ${alias}.short_description AS "shortDescription",
    ${alias}.description, ${alias}.category_id AS "categoryId", ${alias}.is_attributes AS "isAttributes",
    ${alias}.is_active AS "isActive", ${alias}.sold_count AS "soldCount", iso(${alias}.created_at) AS "createdAt"`;
}

const COLUMNS = productColumns("p");

type VariantRow = VariantJson & { productId: string };

/** Variants of many products in one statement; the option pairs of each variant come along as a JSON array. */
const VARIANTS_SQL = `
  SELECT v.product_id AS "productId", v.id, v.price::float8 AS price, v.discount_type AS "discountType",
         v.discount_value::float8 AS "discountValue", v.sale_price::float8 AS "salePrice",
         v.is_inventory AS "isInventory", v.quantity, v.sku, v.image,
         COALESCE((
           SELECT json_agg(json_build_object(
                    'attribute', json_build_object('id', a.id, 'name', a.name, 'slug', a.slug),
                    'attributeValue', json_build_object('id', av.id, 'value', av.value, 'slug', av.slug)
                  ) ORDER BY a.created_at, a.name, a.id)
             FROM product_variant_attributes pva
             JOIN attributes a ON a.id = pva.attribute_id
             JOIN attribute_values av ON av.id = pva.attribute_value_id
            WHERE pva.variant_id = v.id
         ), '[]'::json) AS "variantAttributes"
    FROM product_variants v
   WHERE v.product_id = ANY($1::uuid[])
   ORDER BY v.product_id, v.position, v.created_at, v.id`;

/** Adds `variants` to each row (ordered by position, then creation time). */
export async function attachVariants<R extends { id: string }>(q: Queryable, rows: R[]): Promise<(R & { variants: VariantJson[] })[]> {
  if (rows.length === 0) return [];
  const variantRows = await q.query<VariantRow>(VARIANTS_SQL, [rows.map((r) => r.id)]);
  const byProduct = new Map<string, VariantJson[]>();
  for (const row of variantRows) {
    const variant: VariantJson = {
      id: row.id,
      price: row.price,
      discountType: row.discountType,
      discountValue: row.discountValue,
      salePrice: row.salePrice,
      isInventory: row.isInventory,
      quantity: row.quantity,
      sku: row.sku,
      image: row.image,
      variantAttributes: row.variantAttributes,
    };
    const list = byProduct.get(row.productId);
    if (list) list.push(variant);
    else byProduct.set(row.productId, [variant]);
  }
  return rows.map((r) => ({ ...r, variants: byProduct.get(r.id) ?? [] }));
}

/** One product by id (any active state), or null. */
export async function getProductById(q: Queryable, id: string): Promise<ProductJson | null> {
  const rows = await q.query<ProductRow>(`SELECT ${COLUMNS} FROM products p WHERE p.id = $1`, [id]);
  return (await attachVariants(q, rows))[0] ?? null;
}

/** An active product by slug (case-insensitive), or null. Inactive products are invisible to the storefront. */
export async function getActiveProductBySlug(q: Queryable, slug: string): Promise<ProductJson | null> {
  const rows = await q.query<ProductRow>(`SELECT ${COLUMNS} FROM products p WHERE lower(p.slug) = lower($1) AND p.is_active`, [slug]);
  return (await attachVariants(q, rows))[0] ?? null;
}

/** Up to `limit` active products of the same category as `productId` (excluding it), newest first. Unknown id -> []. */
export async function similarProducts(q: Queryable, productId: string, limit: number): Promise<ProductJson[]> {
  const rows = await q.query<ProductRow>(
    `SELECT ${COLUMNS} FROM products p
      WHERE p.is_active AND p.id <> $1::uuid
        AND p.category_id = (SELECT category_id FROM products WHERE id = $1::uuid)
      ORDER BY p.created_at DESC, p.id DESC LIMIT $2`,
    [productId, limit]
  );
  return attachVariants(q, rows);
}

/** `sort` query values -> ORDER BY (whitelist; never interpolate the raw value). `price` sorts need the variant price join. */
const SORTS: Record<string, { orderBy: string; price?: true }> = {
  "-createdAt": { orderBy: "p.created_at DESC, p.id DESC" },
  createdAt: { orderBy: "p.created_at ASC, p.id ASC" },
  name: { orderBy: "lower(p.name) ASC, p.id ASC" },
  "-name": { orderBy: "lower(p.name) DESC, p.id DESC" },
  minPrice: { orderBy: "pv.min_price ASC NULLS LAST, p.created_at DESC, p.id DESC", price: true },
  "-maxPrice": { orderBy: "pv.max_price DESC NULLS LAST, p.created_at DESC, p.id DESC", price: true },
  "-soldCount": { orderBy: "p.sold_count DESC, p.created_at DESC, p.id DESC" },
};

export const DEFAULT_SORT = "-createdAt";

/** Validates a `sort` query value (400 on anything outside the whitelist). */
export function sortKey(raw: string | undefined): string {
  const key = raw ?? DEFAULT_SORT;
  if (!Object.hasOwn(SORTS, key)) throw new ApiError("Invalid sort.", 400);
  return key;
}

export type ProductListSpec = {
  /** Optional `WITH ...` prefix (e.g. a recursive category tree); its parameters are part of `params`. */
  with?: string;
  /** SQL conditions on the `p` alias, combined with AND; they reference `params` as $1..$n. */
  conditions: string[];
  params: unknown[];
  sort: string;
  limit: number;
  offset: number;
};

/** A page of products (with variants) plus the total number of matches. */
export async function listProducts(q: Queryable, spec: ProductListSpec): Promise<{ items: ProductJson[]; total: number }> {
  const where = spec.conditions.length > 0 ? `WHERE ${spec.conditions.join(" AND ")}` : "";
  const prefix = spec.with ? `${spec.with} ` : "";
  const sort = SORTS[spec.sort];
  const join = sort.price
    ? `LEFT JOIN (SELECT product_id, min(sale_price) AS min_price, max(sale_price) AS max_price
                    FROM product_variants GROUP BY product_id) pv ON pv.product_id = p.id`
    : "";
  const limitIdx = spec.params.length + 1;
  const [counts, rows] = await Promise.all([
    q.query<{ n: number }>(`${prefix}SELECT count(*)::int AS n FROM products p ${where}`, spec.params),
    q.query<ProductRow>(
      `${prefix}SELECT ${COLUMNS} FROM products p ${join} ${where} ORDER BY ${sort.orderBy} LIMIT $${limitIdx} OFFSET $${limitIdx + 1}`,
      [...spec.params, spec.limit, spec.offset]
    ),
  ]);
  return { items: await attachVariants(q, rows), total: counts[0]?.n ?? 0 };
}

/** The newest `perCategory` active products of each feature category (sub-categories included), keyed by category id. */
export async function newestByFeatureCategory(q: Queryable, perCategory: number): Promise<Map<number, ProductJson[]>> {
  const rows = await q.query<ProductRow & { rootId: number }>(
    `WITH RECURSIVE tree(root_id, id) AS (
       SELECT id, id FROM categories WHERE feature_category
       UNION
       SELECT t.root_id, c.id FROM categories c JOIN tree t ON c.parent_id = t.id
     )
     SELECT r.root_id AS "rootId", x.*
       FROM (SELECT DISTINCT root_id FROM tree) r
      CROSS JOIN LATERAL (
        SELECT ${COLUMNS} FROM products p
         WHERE p.is_active AND p.category_id IN (SELECT id FROM tree WHERE root_id = r.root_id)
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $1
      ) x
      ORDER BY r.root_id, x."createdAt" DESC, x.id DESC`,
    [perCategory]
  );
  const withVariants = await attachVariants(q, rows);
  const byCategory = new Map<number, ProductJson[]>();
  for (const row of withVariants) {
    const { rootId, ...rest } = row;
    const product: ProductJson = rest;
    const list = byCategory.get(rootId);
    if (list) list.push(product);
    else byCategory.set(rootId, [product]);
  }
  return byCategory;
}

/** Escapes `\`, `%` and `_` so user text matches literally inside `ILIKE ... ESCAPE '\'`. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, "\\$&")}%`;
}
