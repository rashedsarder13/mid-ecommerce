// Product endpoints: public storefront reads (/user-app/products*, active products only) and admin CRUD
// (/admin-app/products*). Every product has the BackendProduct shape (see src/server/catalog/product-json.ts).
import {
  getActiveProductBySlug,
  getProductById,
  likePattern,
  listProducts,
  newestByFeatureCategory,
  similarProducts,
  sortKey,
  type ProductListSpec,
} from "@/server/catalog/product-json";
import { createProduct, deleteProduct, updateProduct } from "@/server/catalog/product-write";
import { db } from "@/server/db";
import {
  ApiError,
  isUuid,
  pagination,
  parseFilter,
  parsePaging,
  type HandlerContext,
  type HandlerResult,
  type Query,
  type Route,
} from "@/server/http";
import { categorySelect, type CategoryJson } from "@/server/modules/categories";

const NOT_FOUND = "Product not found.";
const SIMILAR_LIMIT = 8;
const FEATURE_CATEGORY_PRODUCTS = 8;
const MAX_SEARCH_LENGTH = 100;

/** A boolean filter value (`true`/`false`, or the same as a string); undefined when the key is absent. */
function filterBoolean(filter: Record<string, unknown>, key: string): boolean | undefined {
  const v = filter[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  throw new ApiError("Invalid filter.", 400);
}

/** `categoryId` query param: a positive integer (400 otherwise); undefined when absent. */
function categoryIdParam(query: Query): number | undefined {
  const raw = query.categoryId;
  if (raw === undefined) return undefined;
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) throw new ApiError("Invalid category.", 400);
  return Number(raw);
}

/**
 * The paging/sort/search/category/filter parts shared by the public and admin lists.
 * Public lists only ever show active products, whatever `filter` says.
 */
function listSpec(ctx: HandlerContext, scope: "public" | "admin"): ProductListSpec {
  const { limit, offset } = parsePaging(ctx.query);
  const sort = sortKey(ctx.query.sort);
  const filter = parseFilter(ctx.query);
  const isActive = filterBoolean(filter, "isActive");
  const isAttributes = filterBoolean(filter, "isAttributes");
  const categoryId = categoryIdParam(ctx.query);

  const conditions: string[] = [];
  const params: unknown[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (scope === "public") conditions.push("p.is_active");
  else if (isActive !== undefined) conditions.push(`p.is_active = ${bind(isActive)}`);
  if (isAttributes !== undefined) conditions.push(`p.is_attributes = ${bind(isAttributes)}`);
  if (categoryId !== undefined) conditions.push(`p.category_id = ${bind(categoryId)}`);

  const term = (ctx.query.search ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
  if (term) {
    const pattern = bind(likePattern(term));
    conditions.push(`(p.name ILIKE ${pattern} ESCAPE '\\' OR p.description ILIKE ${pattern} ESCAPE '\\')`);
  }
  return { conditions, params, sort, limit, offset };
}

async function runList(ctx: HandlerContext, spec: ProductListSpec): Promise<HandlerResult> {
  const { page, limit } = parsePaging(ctx.query);
  const { items, total } = await listProducts(db, spec);
  return { data: items, pagination: pagination(total, page, limit) };
}

/** The category with this slug (bound as `$<param>`) and every category below it. */
const categoryTree = (param: number) => `WITH RECURSIVE tree(id) AS (
  SELECT id FROM categories WHERE lower(slug) = lower($${param})
  UNION
  SELECT c.id FROM categories c JOIN tree t ON c.parent_id = t.id
)`;

export const routes: Route[] = [
  /* ---------- public storefront ---------- */
  {
    method: "GET",
    pattern: "/user-app/products",
    auth: "public",
    handler: (ctx) => runList(ctx, listSpec(ctx, "public")),
  },
  {
    // Literal segment: wins over "/user-app/products/:slug".
    method: "GET",
    pattern: "/user-app/products/feature-categories",
    auth: "public",
    async handler() {
      const categories = await db.query<CategoryJson>(
        `SELECT ${categorySelect("c")} FROM categories c WHERE c.feature_category ORDER BY c.feature_serial NULLS LAST, c.id`
      );
      const products = categories.length > 0 ? await newestByFeatureCategory(db, FEATURE_CATEGORY_PRODUCTS) : new Map();
      return { data: categories.map((c) => ({ ...c, products: products.get(c.id) ?? [] })) };
    },
  },
  {
    method: "GET",
    pattern: "/user-app/products/category/:categorySlug",
    auth: "public",
    async handler(ctx) {
      const spec = listSpec(ctx, "public");
      // The category and every category below it; an unknown slug gives an empty list, not an error.
      return runList(ctx, {
        ...spec,
        with: categoryTree(spec.params.length + 1),
        conditions: [...spec.conditions, "p.category_id IN (SELECT id FROM tree)"],
        params: [...spec.params, ctx.params.categorySlug],
      });
    },
  },
  {
    method: "GET",
    pattern: "/user-app/products/similar/:productId",
    auth: "public",
    async handler(ctx) {
      const id = ctx.params.productId;
      return { data: isUuid(id) ? await similarProducts(db, id, SIMILAR_LIMIT) : [] };
    },
  },
  {
    method: "GET",
    pattern: "/user-app/products/:slug",
    auth: "public",
    async handler(ctx) {
      const product = await getActiveProductBySlug(db, ctx.params.slug);
      if (!product) throw new ApiError(NOT_FOUND, 404);
      return { data: product };
    },
  },

  /* ---------- admin ---------- */
  {
    method: "GET",
    pattern: "/admin-app/products",
    auth: "admin",
    handler: (ctx) => runList(ctx, listSpec(ctx, "admin")),
  },
  {
    method: "GET",
    pattern: "/admin-app/products/:id",
    auth: "admin",
    async handler(ctx) {
      const product = isUuid(ctx.params.id) ? await getProductById(db, ctx.params.id) : null;
      if (!product) throw new ApiError(NOT_FOUND, 404);
      return { data: product };
    },
  },
  {
    method: "POST",
    pattern: "/admin-app/products",
    auth: "admin",
    async handler(ctx) {
      return { status: 201, data: await createProduct(ctx.body, { adminId: ctx.admin?.id }), message: "Product created." };
    },
  },
  {
    method: "PATCH",
    pattern: "/admin-app/products/:id",
    auth: "admin",
    async handler(ctx) {
      if (!isUuid(ctx.params.id)) throw new ApiError(NOT_FOUND, 404);
      const product = await updateProduct(ctx.params.id, ctx.body, { adminId: ctx.admin?.id });
      if (!product) throw new ApiError(NOT_FOUND, 404);
      return { data: product, message: "Product updated." };
    },
  },
  {
    method: "DELETE",
    pattern: "/admin-app/products/:id",
    auth: "admin",
    async handler(ctx) {
      if (!isUuid(ctx.params.id) || !(await deleteProduct(ctx.params.id))) throw new ApiError(NOT_FOUND, 404);
      return { message: "Product deleted." };
    },
  },
];
