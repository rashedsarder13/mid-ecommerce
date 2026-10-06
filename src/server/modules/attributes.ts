// Variant options ("attributes", e.g. Colour) and their values (e.g. Ruby). Admin only.
// Options and values that any product variant uses cannot be deleted (409 with the number of variants using them).
import { db } from "@/server/db";
import { ApiError, bodyObject, isUuid, pgErrorCode, slugify, str, type Route } from "@/server/http";

type ValueJson = { id: string; value: string; slug: string };
type AttributeJson = { id: string; name: string; slug: string; attributeValues: ValueJson[] };

const NOT_FOUND_ATTRIBUTE = "Option not found.";
const NOT_FOUND_VALUE = "Value not found.";

const ATTRIBUTE_SELECT = `
  SELECT a.id, a.name, a.slug,
         COALESCE((SELECT json_agg(json_build_object('id', v.id, 'value', v.value, 'slug', v.slug) ORDER BY v.created_at, v.id)
                     FROM attribute_values v WHERE v.attribute_id = a.id), '[]'::json) AS "attributeValues"
    FROM attributes a`;

async function getAttribute(id: string): Promise<AttributeJson | null> {
  if (!isUuid(id)) return null;
  return db.one<AttributeJson>(`${ATTRIBUTE_SELECT} WHERE a.id = $1`, [id]);
}

function usedBy(n: number, what: "option" | "value"): ApiError {
  const subject = what === "option" ? "This option" : "This value";
  return new ApiError(`${subject} is used by ${n} product variant(s). Remove it from those products first.`, 409);
}

const nameTaken = (name: string) => new ApiError(`An option named "${name}" already exists.`, 409);
const valueTaken = (value: string, attribute: string) => new ApiError(`"${attribute}" already has a value "${value}".`, 409);

export const routes: Route[] = [
  {
    method: "GET",
    pattern: "/admin-app/variant-attributes/all-with-values",
    auth: "admin",
    async handler() {
      const rows = await db.query<AttributeJson>(`${ATTRIBUTE_SELECT} ORDER BY lower(a.name), a.id`);
      return { data: rows };
    },
  },
  {
    method: "POST",
    pattern: "/admin-app/attributes",
    auth: "admin",
    async handler(ctx) {
      const name = str(bodyObject(ctx.body), "name", { required: true, max: 100, label: "name" })!;
      const taken = await db.query("SELECT 1 FROM attributes WHERE lower(name) = lower($1)", [name]);
      if (taken.length > 0) throw nameTaken(name);
      try {
        const rows = await db.query<{ id: string; name: string; slug: string }>(
          "INSERT INTO attributes (name, slug) VALUES ($1, $2) RETURNING id, name, slug",
          [name, slugify(name) || "option"]
        );
        return { status: 201, data: { ...rows[0], attributeValues: [] }, message: "Option created." };
      } catch (err) {
        if (pgErrorCode(err) === "23505") throw nameTaken(name);
        throw err;
      }
    },
  },
  {
    method: "PATCH",
    pattern: "/admin-app/attributes/:id",
    auth: "admin",
    async handler(ctx) {
      const existing = await getAttribute(ctx.params.id);
      if (!existing) throw new ApiError(NOT_FOUND_ATTRIBUTE, 404);
      const name = str(bodyObject(ctx.body), "name", { required: true, max: 100, label: "name" })!;
      const taken = await db.query("SELECT 1 FROM attributes WHERE lower(name) = lower($1) AND id <> $2", [name, existing.id]);
      if (taken.length > 0) throw nameTaken(name);
      try {
        await db.query("UPDATE attributes SET name = $2, slug = $3 WHERE id = $1", [existing.id, name, slugify(name) || "option"]);
      } catch (err) {
        if (pgErrorCode(err) === "23505") throw nameTaken(name);
        throw err;
      }
      return { data: await getAttribute(existing.id), message: "Option renamed." };
    },
  },
  {
    method: "DELETE",
    pattern: "/admin-app/attributes/:id",
    auth: "admin",
    async handler(ctx) {
      const existing = await getAttribute(ctx.params.id);
      if (!existing) throw new ApiError(NOT_FOUND_ATTRIBUTE, 404);
      const [{ n }] = await db.query<{ n: number }>(
        "SELECT count(DISTINCT variant_id)::int AS n FROM product_variant_attributes WHERE attribute_id = $1",
        [existing.id]
      );
      if (n > 0) throw usedBy(n, "option");
      await db.query("DELETE FROM attributes WHERE id = $1", [existing.id]); // its values go with it (ON DELETE CASCADE)
      return { message: "Option deleted." };
    },
  },
  {
    method: "POST",
    pattern: "/admin-app/attribute-values",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      const attributeId = body.attributeId;
      const attribute = isUuid(attributeId) ? await getAttribute(attributeId) : null;
      if (!attribute) throw new ApiError(NOT_FOUND_ATTRIBUTE, 404);
      const value = str(body, "value", { required: true, max: 100, label: "value" })!;
      const taken = await db.query("SELECT 1 FROM attribute_values WHERE attribute_id = $1 AND lower(value) = lower($2)", [attribute.id, value]);
      if (taken.length > 0) throw valueTaken(value, attribute.name);
      try {
        const rows = await db.query<ValueJson>(
          "INSERT INTO attribute_values (attribute_id, value, slug) VALUES ($1, $2, $3) RETURNING id, value, slug",
          [attribute.id, value, slugify(value) || "value"]
        );
        return { status: 201, data: { ...rows[0], attributeId: attribute.id }, message: "Value added." };
      } catch (err) {
        if (pgErrorCode(err) === "23505") throw valueTaken(value, attribute.name);
        throw err;
      }
    },
  },
  {
    method: "DELETE",
    pattern: "/admin-app/attribute-values/:id",
    auth: "admin",
    async handler(ctx) {
      const id = ctx.params.id;
      if (!isUuid(id) || !(await db.one("SELECT 1 FROM attribute_values WHERE id = $1", [id]))) throw new ApiError(NOT_FOUND_VALUE, 404);
      const [{ n }] = await db.query<{ n: number }>(
        "SELECT count(DISTINCT variant_id)::int AS n FROM product_variant_attributes WHERE attribute_value_id = $1",
        [id]
      );
      if (n > 0) throw usedBy(n, "value");
      await db.query("DELETE FROM attribute_values WHERE id = $1", [id]);
      return { message: "Value deleted." };
    },
  },
];
