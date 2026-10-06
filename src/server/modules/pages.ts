// CMS pages (shipping / returns / privacy / terms): admin-edited HTML addressed by slug.
import { db } from "@/server/db";
import { ApiError, bodyObject, isUuid, slugify, str, type Route } from "@/server/http";

/** The JSON shape of a page (matches `CmsPage` in src/lib/repository.ts). */
export type PageJson = { id: string; name: string; slug: string; details: string; updatedAt: string };

const SELECT = `id, name, slug, details, iso(updated_at) AS "updatedAt"`;
const MAX_DETAILS = 500_000;

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/user-app/pages/:slug",
    auth: "public",
    async handler(ctx) {
      const page = await db.one<PageJson>(`SELECT ${SELECT} FROM pages WHERE slug = lower($1)`, [ctx.params.slug]);
      if (!page) throw new ApiError("Not found.", 404);
      return { data: page };
    },
  },
  {
    method: "GET",
    pattern: "/admin-app/pages",
    auth: "admin",
    async handler() {
      return { data: await db.query<PageJson>(`SELECT ${SELECT} FROM pages ORDER BY name, id`) };
    },
  },
  {
    // Upsert by slug (the given slug, else one generated from the name).
    method: "POST",
    pattern: "/admin-app/pages",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      const name = str(body, "name", { required: true, max: 150 })!;
      const slug = slugify(str(body, "slug", { max: 200 }) || name);
      if (!slug) throw new ApiError("Slug must contain letters or numbers.", 400);
      const details = body.details === undefined || body.details === null ? "" : body.details;
      if (typeof details !== "string") throw new ApiError("Details must be text.", 400);
      if (details.length > MAX_DETAILS) throw new ApiError("The page content is too long.", 400);

      const rows = await db.query<PageJson & { inserted: boolean }>(
        `WITH p AS (
           INSERT INTO pages (name, slug, details) VALUES ($1, $2, $3)
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, details = EXCLUDED.details, updated_at = now()
           RETURNING *, (xmax = 0) AS inserted
         ) SELECT ${SELECT}, inserted FROM p`,
        [name, slug, details]
      );
      const { inserted, ...page } = rows[0];
      return { status: inserted ? 201 : 200, data: page, message: "Page saved." };
    },
  },
  {
    method: "DELETE",
    pattern: "/admin-app/pages/:id",
    auth: "admin",
    async handler(ctx) {
      if (!isUuid(ctx.params.id)) throw new ApiError("Not found.", 404);
      const rows = await db.query("DELETE FROM pages WHERE id = $1 RETURNING id", [ctx.params.id]);
      if (rows.length === 0) throw new ApiError("Not found.", 404);
      return { message: "Page deleted." };
    },
  },
];
