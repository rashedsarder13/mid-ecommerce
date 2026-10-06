// Category endpoints (public list + header, admin CRUD, header and home-section sets).
// Category ids are integers (JSON numbers); every category object has the BackendCategory shape.
import { db, tx, type Queryable } from "@/server/db";
import {
  ApiError,
  bodyObject,
  pagination,
  parsePaging,
  pgErrorCode,
  slugify,
  str,
  type HandlerContext,
  type HandlerResult,
  type Route,
} from "@/server/http";

/** The JSON shape of a category (matches `BackendCategory` in src/lib/server/mappers.ts). */
export type CategoryJson = {
  id: number;
  name: string;
  slug: string;
  image: string | null;
  headerCategory: boolean;
  featureCategory: boolean;
  featureSerial: number | null;
  campaigns: string | null;
  parentId: number | null;
};

/** Column list producing a `CategoryJson` row; `alias` is the table alias in the caller's query. */
export function categorySelect(alias = "c"): string {
  return `${alias}.id, ${alias}.name, ${alias}.slug, ${alias}.image,
    ${alias}.header_category AS "headerCategory", ${alias}.feature_category AS "featureCategory",
    ${alias}.feature_serial AS "featureSerial", ${alias}.campaigns, ${alias}.parent_id AS "parentId"`;
}

const SELECT = categorySelect("c");

/** `sort` query values -> ORDER BY (whitelist; never interpolate the raw value). */
const SORTS: Record<string, string> = {
  name: "lower(c.name) ASC, c.id ASC",
  "-name": "lower(c.name) DESC, c.id DESC",
  createdAt: "c.created_at ASC, c.id ASC",
  "-createdAt": "c.created_at DESC, c.id DESC",
};

const MAX_HEADER_CATEGORIES = 3;
const MAX_FEATURE_CATEGORIES = 6;
const SLUG_TAKEN = "A category with this slug already exists.";

/** A positive int4 from a URL segment, or null. */
function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
}

/** A positive integer from a JSON value (number or digit string). */
function toCategoryId(value: unknown, what: string): number {
  const n = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 2_147_483_647) {
    throw new ApiError(`${what} must be a valid category id.`, 400);
  }
  return n;
}

async function getCategory(q: Queryable, id: number): Promise<CategoryJson | null> {
  const rows = await q.query<CategoryJson>(`SELECT ${SELECT} FROM categories c WHERE c.id = $1`, [id]);
  return rows[0] ?? null;
}

async function listCategories(ctx: HandlerContext): Promise<HandlerResult> {
  const { page, limit, offset } = parsePaging(ctx.query);
  const sortKey = ctx.query.sort ?? "name";
  const orderBy = Object.hasOwn(SORTS, sortKey) ? SORTS[sortKey] : null;
  if (!orderBy) throw new ApiError("Invalid sort.", 400);
  const [{ n }] = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM categories");
  const rows = await db.query<CategoryJson>(`SELECT ${SELECT} FROM categories c ORDER BY ${orderBy} LIMIT $1 OFFSET $2`, [limit, offset]);
  return { data: rows, pagination: pagination(n, page, limit) };
}

async function headerCategories(q: Queryable): Promise<CategoryJson[]> {
  return q.query<CategoryJson>(
    `SELECT ${SELECT} FROM categories c WHERE c.header_category ORDER BY c.header_serial NULLS LAST, c.id`
  );
}

async function featureCategories(q: Queryable): Promise<CategoryJson[]> {
  return q.query<CategoryJson>(
    `SELECT ${SELECT} FROM categories c WHERE c.feature_category ORDER BY c.feature_serial NULLS LAST, c.id`
  );
}

/** Text that may be cleared: "" or null -> null. `undefined` means "not sent". */
function nullableText(o: Record<string, unknown>, key: string, max: number, label: string): string | null | undefined {
  if (!(key in o)) return undefined;
  if (o[key] === null) return null;
  return str(o, key, { max, label }) || null;
}

/** `parentId`: undefined = not sent, null = no parent, otherwise a category id. */
function parentIdField(o: Record<string, unknown>): number | null | undefined {
  if (!("parentId" in o)) return undefined;
  if (o.parentId === null || o.parentId === "") return null;
  return toCategoryId(o.parentId, "Parent category");
}

/** The parent must exist and must not be the category itself or one of its descendants. */
async function assertValidParent(parentId: number, selfId: number | null): Promise<void> {
  if (!(await getCategory(db, parentId))) throw new ApiError("Parent category not found.", 400);
  if (selfId === null) return;
  if (parentId === selfId) throw new ApiError("A category cannot be its own parent.", 400);
  // Walk up from the new parent: reaching the category itself would create a loop.
  const loop = await db.query(
    `WITH RECURSIVE up(id, parent_id) AS (
       SELECT id, parent_id FROM categories WHERE id = $1
       UNION
       SELECT c.id, c.parent_id FROM categories c JOIN up ON c.id = up.parent_id
     ) SELECT 1 FROM up WHERE id = $2`,
    [parentId, selfId]
  );
  if (loop.length > 0) throw new ApiError("A category cannot be moved under one of its own sub-categories.", 400);
}

function slugField(o: Record<string, unknown>, required: boolean): string | undefined {
  const raw = str(o, "slug", { required, max: 200 });
  if (raw === undefined) return undefined;
  const slug = slugify(raw);
  if (!slug) throw new ApiError("Slug must contain letters or numbers.", 400);
  return slug;
}

/** Rethrows a unique violation (the lower(slug) index) as a readable 409. */
function slugConflict(err: unknown): never {
  if (pgErrorCode(err) === "23505") throw new ApiError(SLUG_TAKEN, 409);
  throw err;
}

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/user-app/categories",
    auth: "public",
    handler: listCategories,
  },
  {
    method: "GET",
    pattern: "/user-app/categories/header",
    auth: "public",
    async handler() {
      return { data: await headerCategories(db) };
    },
  },
  {
    method: "GET",
    pattern: "/admin-app/categories",
    auth: "admin",
    handler: listCategories,
  },
  {
    method: "GET",
    pattern: "/admin-app/categories/:id",
    auth: "admin",
    async handler(ctx) {
      const id = parseId(ctx.params.id);
      const category = id === null ? null : await getCategory(db, id);
      if (!category) throw new ApiError("Not found.", 404);
      return { data: category };
    },
  },
  {
    method: "POST",
    pattern: "/admin-app/categories",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      const name = str(body, "name", { required: true, max: 100 })!;
      const slug = slugField(body, true)!;
      const image = nullableText(body, "image", 500, "Image") ?? null;
      const campaigns = nullableText(body, "campaigns", 100, "Campaigns") ?? null;
      const parentId = parentIdField(body) ?? null;
      if (parentId !== null) await assertValidParent(parentId, null);
      try {
        const rows = await db.query<CategoryJson>(
          `WITH c AS (
             INSERT INTO categories (name, slug, image, campaigns, parent_id) VALUES ($1, $2, $3, $4, $5) RETURNING *
           ) SELECT ${SELECT} FROM c`,
          [name, slug, image, campaigns, parentId]
        );
        return { status: 201, data: rows[0], message: "Category created." };
      } catch (err) {
        return slugConflict(err);
      }
    },
  },
  {
    method: "PATCH",
    pattern: "/admin-app/categories/:id",
    auth: "admin",
    async handler(ctx) {
      const id = parseId(ctx.params.id);
      if (id === null || !(await getCategory(db, id))) throw new ApiError("Not found.", 404);
      const body = bodyObject(ctx.body);

      const sets: string[] = [];
      const values: unknown[] = [id];
      const set = (column: string, value: unknown) => {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
      };

      const name = str(body, "name", { max: 100 });
      if (name !== undefined) {
        if (!name) throw new ApiError("Name is required.", 400);
        set("name", name);
      }
      const slug = slugField(body, false);
      if (slug !== undefined) set("slug", slug);
      const image = nullableText(body, "image", 500, "Image");
      if (image !== undefined) set("image", image);
      const campaigns = nullableText(body, "campaigns", 100, "Campaigns");
      if (campaigns !== undefined) set("campaigns", campaigns);
      const parentId = parentIdField(body);
      if (parentId !== undefined) {
        if (parentId !== null) await assertValidParent(parentId, id);
        set("parent_id", parentId);
      }

      if (sets.length === 0) return { data: await getCategory(db, id) };
      try {
        const rows = await db.query<CategoryJson>(
          `WITH c AS (
             UPDATE categories SET ${sets.join(", ")}, updated_at = now() WHERE id = $1 RETURNING *
           ) SELECT ${SELECT} FROM c`,
          values
        );
        if (!rows[0]) throw new ApiError("Not found.", 404);
        return { data: rows[0], message: "Category updated." };
      } catch (err) {
        return slugConflict(err);
      }
    },
  },
  {
    method: "DELETE",
    pattern: "/admin-app/categories/:id",
    auth: "admin",
    async handler(ctx) {
      const id = parseId(ctx.params.id);
      if (id === null || !(await getCategory(db, id))) throw new ApiError("Not found.", 404);
      const [{ n }] = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM products WHERE category_id = $1", [id]);
      if (n > 0) throw new ApiError(`This category still has ${n} product(s). Move or delete them first.`, 409);
      await db.query("DELETE FROM categories WHERE id = $1", [id]); // sub-categories become top-level (ON DELETE SET NULL)
      return { message: "Category deleted." };
    },
  },
  {
    method: "PUT",
    pattern: "/admin-app/categories/header",
    auth: "admin",
    async handler(ctx) {
      const { categoryIds } = bodyObject(ctx.body);
      if (!Array.isArray(categoryIds)) throw new ApiError("categoryIds must be a list of category ids.", 400);
      if (categoryIds.length > MAX_HEADER_CATEGORIES) {
        throw new ApiError(`You can pick at most ${MAX_HEADER_CATEGORIES} header categories.`, 400);
      }
      const ids = categoryIds.map((v) => toCategoryId(v, "Each header category"));
      if (new Set(ids).size !== ids.length) throw new ApiError("Each category can only be picked once.", 400);

      const data = await tx(async (q) => {
        const found = await q.query<{ n: number }>("SELECT count(*)::int AS n FROM categories WHERE id = ANY($1::int[])", [ids]);
        if (found[0].n !== ids.length) throw new ApiError("One or more of those categories no longer exist.", 400);
        await q.query(
          "UPDATE categories SET header_category = false, header_serial = NULL, updated_at = now() WHERE header_category OR header_serial IS NOT NULL"
        );
        if (ids.length > 0) {
          await q.query(
            `UPDATE categories c SET header_category = true, header_serial = v.serial, updated_at = now()
               FROM unnest($1::int[]) WITH ORDINALITY AS v(id, serial) WHERE c.id = v.id`,
            [ids]
          );
        }
        return headerCategories(q);
      });
      return { data, message: "Header categories saved." };
    },
  },
  {
    method: "PUT",
    pattern: "/admin-app/categories/feature",
    auth: "admin",
    async handler(ctx) {
      const { categories } = bodyObject(ctx.body);
      if (!Array.isArray(categories)) throw new ApiError("categories must be a list of { categoryId, serial }.", 400);
      if (categories.length > MAX_FEATURE_CATEGORIES) {
        throw new ApiError(`You can feature at most ${MAX_FEATURE_CATEGORIES} categories.`, 400);
      }
      const entries = categories.map((item) => {
        const o = bodyObject(item);
        const serial = o.serial;
        if (typeof serial !== "number" || !Number.isInteger(serial) || serial < 1 || serial > MAX_FEATURE_CATEGORIES) {
          throw new ApiError(`Serial must be a whole number from 1 to ${MAX_FEATURE_CATEGORIES}.`, 400);
        }
        return { id: toCategoryId(o.categoryId, "Each featured category"), serial };
      });
      if (new Set(entries.map((e) => e.id)).size !== entries.length) throw new ApiError("Each category can only be featured once.", 400);
      if (new Set(entries.map((e) => e.serial)).size !== entries.length) throw new ApiError("Each serial number can only be used once.", 400);

      const ids = entries.map((e) => e.id);
      const serials = entries.map((e) => e.serial);
      const data = await tx(async (q) => {
        const found = await q.query<{ n: number }>("SELECT count(*)::int AS n FROM categories WHERE id = ANY($1::int[])", [ids]);
        if (found[0].n !== ids.length) throw new ApiError("One or more of those categories no longer exist.", 400);
        await q.query(
          "UPDATE categories SET feature_category = false, feature_serial = NULL, updated_at = now() WHERE feature_category OR feature_serial IS NOT NULL"
        );
        if (entries.length > 0) {
          await q.query(
            `UPDATE categories c SET feature_category = true, feature_serial = v.serial, updated_at = now()
               FROM unnest($1::int[], $2::int[]) AS v(id, serial) WHERE c.id = v.id`,
            [ids, serials]
          );
        }
        return featureCategories(q);
      });
      return { data, message: "Home sections saved." };
    },
  },
];
