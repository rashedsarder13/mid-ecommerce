// Builds the OpenAPI 3.1 document from the live route table (src/server/router.ts) plus the per-route docs in
// operations.ts. Served at /api/docs/openapi.json and rendered by Swagger UI at /api/docs.
import { BRAND } from "@/lib/brand";
import { listRoutes } from "@/server/router";
import { OPERATIONS, type OperationDoc } from "@/server/openapi/operations";
import { schemas, t, type Schema } from "@/server/openapi/schemas";

export const API_BASE = "/api/v1/ecommerce-svc";

const TAGS: { name: string; description: string }[] = [
  { name: "Auth", description: "Admin sign-in. Call admin routes with `Authorization: Bearer <accessToken>`." },
  { name: "Storefront", description: "Public catalogue reads (active products only)." },
  { name: "Checkout", description: "Guest checkout, checkout configuration and order tracking." },
  { name: "Products", description: "Admin product management. Variants carry SKU, price and stock." },
  { name: "Categories", description: "Admin category management." },
  { name: "Variant options", description: "Options such as Colour or Weight and their values." },
  { name: "Inventory", description: "Stock per SKU, low-stock views, adjustments with reasons and the full stock history." },
  { name: "Labels", description: "Barcode label design and print data (Code 128 of the SKU)." },
  { name: "Orders", description: "Admin orders, customers and the dashboard report." },
  { name: "Shipping", description: "Courier booking (Steadfast, Pathao, RedX or manual), shipment tracking and status sync." },
  { name: "Settings", description: "Store settings, content pages and image uploads." },
  { name: "Chat", description: "Admin inbox of the built-in live chat." },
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

export type OpenApiDocument = Record<string, unknown> & { "x-undocumented-routes": string[] };

export function buildOpenApi(): OpenApiDocument {
  const paths: Record<string, Record<string, unknown>> = {};
  const undocumented: string[] = [];

  for (const route of listRoutes()) {
    const key = `${route.method} ${route.pattern}`;
    const doc: OperationDoc = OPERATIONS[key] ?? { tag: "Other", summary: key };
    if (!OPERATIONS[key]) undocumented.push(key);
    const { path, params } = convertPath(route.pattern);
    const fullPath = `${API_BASE}${path}`;
    const isAdmin = route.auth === "admin";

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
    if (isAdmin) errorCodes.add(401);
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
      security: isAdmin ? [{ bearerAuth: [] }] : [],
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

  // Courier webhooks live outside the ecommerce-svc base but belong to the integration story.
  paths["/api/webhooks/couriers/{courier}"] = {
    post: {
      tags: ["Shipping"],
      summary: "Courier status webhook (called by the courier)",
      description:
        "Register this URL in the courier's merchant panel. Steadfast: `Authorization: Bearer <STEADFAST_WEBHOOK_TOKEN>`. Pathao: `X-PATHAO-Signature: <PATHAO_WEBHOOK_SECRET>` (answered with 202). RedX: append `?token=<REDX_WEBHOOK_TOKEN>` to the URL.",
      operationId: "postCourierWebhook",
      parameters: [{ name: "courier", in: "path", required: true, schema: t.enum(["steadfast", "pathao", "redx"]) }],
      requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
      security: [],
      responses: {
        "200": { description: "Accepted (Steadfast, RedX)" },
        "202": { description: "Accepted (Pathao)" },
        "401": { description: "Wrong or missing secret" },
        "503": { description: "The courier's webhook secret is not configured" },
      },
    },
  };

  const usedTags = new Set(Object.values(paths).flatMap((ops) => Object.values(ops).flatMap((op) => (op as { tags: string[] }).tags)));
  return {
    openapi: "3.1.0",
    info: {
      title: `${BRAND.name} ecommerce API`,
      version: "1.0.0",
      description: [
        `The REST API behind the ${BRAND.name} storefront and admin panel. The website calls the very same routes in-process, so this API never drifts from the app.`,
        "",
        "- **Envelope:** every success is `{ data, pagination?, message? }`; every error is `{ message }`.",
        "- **Auth:** routes under `/admin-app/` need `Authorization: Bearer <accessToken>` from `POST /public/auth/login`. Access tokens last 15 minutes; refresh tokens rotate on every use.",
        "- **Money** is a plain number in BDT. **Timestamps** are ISO 8601 UTC; date filters use Asia/Dhaka days.",
        "- **Images:** records store media paths such as `products/x.webp`; load them from `/media/<path>`.",
        "- **CORS:** none. Call it from native apps and servers, not from web pages on other domains.",
      ].join("\n"),
    },
    servers: [{ url: "/", description: "This site" }],
    tags: TAGS.filter((tag) => usedTags.has(tag.name)).concat(usedTags.has("Other") ? [{ name: "Other", description: "Routes without documentation yet." }] : []),
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Access token from POST /public/auth/login" } },
      schemas,
    },
    "x-undocumented-routes": undocumented,
  };
}
