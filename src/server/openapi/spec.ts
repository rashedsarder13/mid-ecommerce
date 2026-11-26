// Builds the OpenAPI 3.1 document from the live route table (src/server/router.ts) plus the per-route docs in
// operations.ts. Served at /api/docs/openapi.json and rendered by Swagger UI at /api/docs.
//
// The document covers the PUBLIC API only (what a mobile app or other client consumes): admin routes, admin
// sign-in, chat and courier webhooks are deliberately left out. See isPublicDocRoute().
import { BRAND } from "@/lib/brand";
import { listRoutes } from "@/server/router";
import { OPERATIONS, type OperationDoc } from "@/server/openapi/operations";
import { schemas as baseSchemas, t, type Schema } from "@/server/openapi/schemas";
import { CHAT_TAG, chatPaths, chatSchemas } from "@/server/openapi/chat";

const schemas: Record<string, Schema> = { ...baseSchemas, ...chatSchemas };

export const API_BASE = "/api/v1/ecommerce-svc";

const TAGS: { name: string; description: string }[] = [
  { name: "Storefront", description: "Public catalogue reads (active products only)." },
  { name: "Checkout", description: "Guest checkout, checkout configuration and order tracking." },
  CHAT_TAG,
];

const STATUS_TEXT: Record<number, string> = {
  400: "Invalid input",
  401: "Missing, invalid or expired access token",
  403: "Cross-site request blocked",
  404: "Not found",
  405: "Method not allowed",
  409: "Conflict (duplicate, in use, sold out, already booked)",
  413: "Payload too large",
  429: "Too many requests",
  502: "The courier refused the request or could not be reached",
  500: "Server error",
};

const errorResponse = (status: number) => ({
  description: STATUS_TEXT[status] ?? "Error",
  content: { "application/json": { schema: t.ref("Error") } },
});

/** "/admin-app/products/:id" -> "/admin-app/products/{id}" and its parameter names. */
function convertPath(pattern: string): { path: string; params: string[] } {
  const params: string[] = [];
  const path = pattern.replace(/:([A-Za-z0-9_]+)/g, (_, name: string) => {
    params.push(name);
    return `{${name}}`;
  });
  return { path, params };
}

function paramSchema(name: string, pattern: string): Schema {
  if (["cityId", "zoneId"].includes(name)) return t.int({ minimum: 1 });
  if (name === "id") return pattern.startsWith("/admin-app/categories/") ? t.int({ minimum: 1 }) : t.uuid();
  if (name === "productId" || name === "variantId") return t.uuid();
  return t.str();
}

function envelope(doc: OperationDoc): Schema {
  const properties: Record<string, Schema> = {};
  const required: string[] = [];
  if (doc.data) {
    properties.data = doc.data;
    required.push("data");
  }
  if (doc.paginated) {
    properties.pagination = t.ref("Pagination");
    required.push("pagination");
  }
  properties.message = t.str({ description: "Short human sentence, present on most writes" });
  return { type: "object", properties, ...(required.length ? { required } : {}) };
}

/** Only storefront/customer routes are documented: no admin routes and no admin sign-in. */
function isPublicDocRoute(route: { auth: string; pattern: string }): boolean {
  return route.auth !== "admin" && !route.pattern.startsWith("/public/auth/");
}

/** Keeps only the component schemas the documented paths reach (directly or through other schemas). */
function usedSchemas(paths: unknown): Record<string, Schema> {
  const refs = (node: unknown) => [...JSON.stringify(node).matchAll(/#\/components\/schemas\/([A-Za-z0-9_.-]+)/g)].map((m) => m[1]);
  const keep = new Set<string>();
  const queue = refs(paths);
  while (queue.length) {
    const name = queue.pop()!;
    if (keep.has(name) || !(name in schemas)) continue;
    keep.add(name);
    queue.push(...refs(schemas[name]));
  }
  return Object.fromEntries(Object.entries(schemas).filter(([name]) => keep.has(name)));
}

export type OpenApiDocument =Record<string, unknown> & { "x-undocumented-routes": string[] };

export function buildOpenApi(): OpenApiDocument {
  const paths: Record<string, Record<string, unknown>> = {};
  const undocumented: string[] = [];

  for (const route of listRoutes().filter(isPublicDocRoute)) {
    const key = `${route.method} ${route.pattern}`;
    const doc: OperationDoc = OPERATIONS[key] ?? { tag: "Other", summary: key };
    if (!OPERATIONS[key]) undocumented.push(key);
    const { path, params } = convertPath(route.pattern);
    const fullPath = `${API_BASE}${path}`;

    const parameters = [
      ...params.map((name) => ({
        name,
        in: "path",
        required: true,
        schema: paramSchema(name, route.pattern),
        ...(doc.params?.[name] ? { description: doc.params[name] } : {}),
      })),
      ...(doc.query ?? []).map((q) => ({
        name: q.name,
        in: "query",
        required: !!q.required,
        schema: q.schema,
        ...(q.description ? { description: q.description } : {}),
      })),
    ];

    const errorCodes = new Set<number>([...(doc.errors ?? []), 500]);
    if (route.method !== "GET" || (doc.query?.length ?? 0) > 0 || params.length > 0) errorCodes.add(400);
    if (params.length > 0) errorCodes.add(404);
    const status = doc.status ?? 200;

    const operation: Record<string, unknown> = {
      tags: [doc.tag],
      summary: doc.summary,
      ...(doc.description ? { description: doc.description } : {}),
      operationId: `${route.method.toLowerCase()}${route.pattern
        .replace(/:([A-Za-z0-9_]+)/g, "By-$1")
        .split(/[/-]/)
        .filter(Boolean)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join("")}`,
      ...(parameters.length ? { parameters } : {}),
      responses: {
        [String(status)]: { description: "Success", content: { "application/json": { schema: envelope(doc) } } },
        ...Object.fromEntries([...errorCodes].sort().map((code) => [String(code), errorResponse(code)])),
      },
      ...(OPERATIONS[key] ? {} : { "x-undocumented": true }),
    };
    if (doc.body) operation.requestBody = { required: true, content: { "application/json": { schema: doc.body } } };
    if (doc.multipart) operation.requestBody = { required: true, content: { "multipart/form-data": { schema: doc.multipart } } };

    paths[fullPath] ??= {};
    paths[fullPath][route.method.toLowerCase()] = operation;
  }

  // Customer-facing chat: plain route handlers outside the route table (admin chat stays undocumented).
  Object.assign(paths, chatPaths);

  const usedTags = new Set(Object.values(paths).flatMap((ops) => Object.values(ops).flatMap((op) => (op as { tags: string[] }).tags)));
  return {
    openapi: "3.1.0",
    info: {
      title: `${BRAND.name} ecommerce API`,
      version: "1.0.0",
      description: [
        `The public REST API of the ${BRAND.name} store, for the mobile app: browse the catalogue, place orders and track them. The website calls the very same routes in-process, so this API never drifts from the app.`,
        "",
        "- **Envelope:** every success is `{ data, pagination?, message? }`; every error is `{ message }`. The **Chat** routes (`/api/chat`) are the exception: they return the payload directly.",
        "- **Auth:** none. Every route here is public.",
        "- **Money** is a plain number in BDT. **Timestamps** are ISO 8601 UTC; date filters use Asia/Dhaka days.",
        "- **Images:** records store media paths such as `products/x.webp`; load them from `/media/<path>`.",
        "- **CORS:** none. Call it from native apps and servers, not from web pages on other domains.",
      ].join("\n"),
    },
    servers: [{ url: "/", description: "This site" }],
    tags: TAGS.filter((tag) => usedTags.has(tag.name)).concat(usedTags.has("Other") ? [{ name: "Other", description: "Routes without documentation yet." }] : []),
    paths,
    components: { schemas: usedSchemas(paths) },
    "x-undocumented-routes": undocumented,
  };
}
