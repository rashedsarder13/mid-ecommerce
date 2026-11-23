// The in-process API: one route table, run through `dispatch()`. Used by src/lib/server/api.ts (no HTTP hop)
// and by the public REST adapter at /api/v1/ecommerce-svc/[...path]. No "server-only" import.
import { verifyAccessToken } from "@/server/auth/tokens";
import {
  toApiError,
  type AdminPrincipal,
  type HandlerContext,
  type HandlerResult,
  type Pagination,
  type Route,
} from "@/server/http";
import { routes as attributes } from "@/server/modules/attributes";
import { routes as auth } from "@/server/modules/auth";
import { routes as categories } from "@/server/modules/categories";
import { routes as chat } from "@/server/modules/chat";
import { routes as customers } from "@/server/modules/customers";
import { routes as inventory } from "@/server/modules/inventory";
import { routes as labels } from "@/server/modules/labels";
import { routes as media } from "@/server/modules/media";
import { routes as orders } from "@/server/modules/orders";
import { routes as pages } from "@/server/modules/pages";
import { routes as products } from "@/server/modules/products";
import { routes as reports } from "@/server/modules/reports";
import { routes as settings } from "@/server/modules/settings";
import { routes as shipping } from "@/server/modules/shipping";

const ALL_ROUTES: Route[] = [
  ...auth,
  ...categories,
  ...products,
  ...attributes,
  ...settings,
  ...pages,
  ...orders,
  ...customers,
  ...reports,
  ...media,
  ...chat,
  ...inventory,
  ...shipping,
  ...labels,
];

/** Every route, for the OpenAPI document (src/server/openapi). */
export const listRoutes = (): readonly Route[] => ALL_ROUTES;

type Compiled = { route: Route; segments: string[]; isParam: boolean[] };

let table: Compiled[] | undefined;

const splitPath = (path: string) => path.split("/").filter(Boolean);

function getTable(): Compiled[] {
  if (table) return table;
  const seen = new Set<string>();
  table = ALL_ROUTES.map((route) => {
    const segments = splitPath(route.pattern);
    const key = `${route.method} /${segments.map((s) => (s.startsWith(":") ? ":" : s)).join("/")}`;
    if (seen.has(key)) throw new Error(`Duplicate API route: ${route.method} ${route.pattern}`);
    seen.add(key);
    return { route, segments, isParam: segments.map((s) => s.startsWith(":")) };
  });
  return table;
}

type Match = { compiled: Compiled; params: Record<string, string> };

/** Routes of `method` that fit the path; literal segments win over ":param" ones, whatever the array order. */
function findRoute(method: string, rawSegments: string[]): { match: Match | null; pathMatched: boolean } {
  let best: Match | null = null;
  let pathMatched = false;
  for (const compiled of getTable()) {
    if (compiled.segments.length !== rawSegments.length) continue;
    const params: Record<string, string> = {};
    let fits = true;
    for (let i = 0; i < rawSegments.length; i++) {
      if (compiled.isParam[i]) params[compiled.segments[i].slice(1)] = rawSegments[i];
      else if (compiled.segments[i] !== rawSegments[i]) {
        fits = false;
        break;
      }
    }
    if (!fits) continue;
    pathMatched = true;
    if (compiled.route.method !== method) continue;
    if (!best || moreSpecific(compiled, best.compiled)) best = { compiled, params };
  }
  return { match: best, pathMatched };
}

/** True when `a` has a literal where `b` has a parameter at the first position they differ. */
function moreSpecific(a: Compiled, b: Compiled): boolean {
  for (let i = 0; i < a.isParam.length; i++) {
    if (a.isParam[i] !== b.isParam[i]) return !a.isParam[i];
  }
  return false;
}

export type DispatchRequest = {
  method?: HandlerContext["method"];
  path: string;
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  formData?: FormData | null;
  /** Access token (the value of the Bearer header), for `auth: "admin"` routes. */
  token?: string | null;
  /** Client IP, for rate limiting. */
  ip?: string;
};

export type DispatchResult = {
  status: number;
  json: { data?: unknown; pagination?: Pagination; message?: string };
};

function failure(status: number, message: string): DispatchResult {
  return { status, json: { message } };
}

/**
 * Runs a request through the route table. Never throws: errors become `{ status, json: { message } }`
 * (5xx are logged). The JSON is round-tripped so in-process callers see exactly what HTTP callers see.
 */
export async function dispatch(req: DispatchRequest): Promise<DispatchResult> {
  const method = req.method ?? "GET";
  const label = `${method} ${req.path}`;
  try {
    const segments: string[] = [];
    for (const raw of splitPath(req.path)) {
      try {
        segments.push(decodeURIComponent(raw));
      } catch {
        return failure(400, "Invalid path.");
      }
    }

    const { match, pathMatched } = findRoute(method, segments);
    if (!match) return pathMatched ? failure(405, "Method not allowed.") : failure(404, "Not found.");

    const { route } = match.compiled;
    let admin: AdminPrincipal | null = null;
    if (route.auth === "admin") {
      admin = await verifyAccessToken(req.token);
      if (!admin) return failure(401, "Unauthorized");
    }

    const query: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.query ?? {})) {
      if (value !== undefined && value !== null && value !== "") query[key] = String(value);
    }

    const result: HandlerResult = await route.handler({
      method,
      path: `/${segments.join("/")}`,
      params: match.params,
      query,
      body: req.body,
      formData: req.formData ?? null,
      admin,
      ip: req.ip,
    });

    const json: DispatchResult["json"] = {};
    if (result.data !== undefined) json.data = result.data;
    if (result.pagination) json.pagination = result.pagination;
    if (result.message) json.message = result.message;
    return { status: result.status ?? 200, json: JSON.parse(JSON.stringify(json)) as DispatchResult["json"] };
  } catch (err) {
    const apiError = toApiError(err);
    if (apiError.status >= 500) console.error(`[api] ${label} -> ${apiError.status}`, err);
    return failure(apiError.status, apiError.message);
  }
}
