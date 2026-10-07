// Shared types and helpers for the in-process API (see router.ts and modules/*).
// No "server-only" import: src/proxy.ts reaches this file through the session helpers.

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type Pagination = { totalItems: number; totalPages: number; currentPage: number; pageSize: number };

export type HandlerResult = {
  data?: unknown;
  pagination?: Pagination;
  message?: string;
  /** HTTP status, default 200. */
  status?: number;
};

/** Flattened search params (when a key repeats, the last value wins). */
export type Query = Record<string, string>;

export type AdminPrincipal = { id: string; email: string };

export type HandlerContext = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** e.g. "/admin-app/products/abc" */
  path: string;
  /** From ":name" segments, already URI-decoded. */
  params: Record<string, string>;
  query: Query;
  /** Parsed JSON body, or undefined. */
  body: unknown;
  formData: FormData | null;
  /** Non-null on `auth: "admin"` routes. */
  admin: AdminPrincipal | null;
  /** Client IP when the caller knows it (used for rate limiting). */
  ip?: string;
};

export type Route = {
  method: HandlerContext["method"];
  /** e.g. "/admin-app/products/:id" — literal segments beat ":param" segments. */
  pattern: string;
  auth: "public" | "admin";
  handler: (ctx: HandlerContext) => Promise<HandlerResult>;
};

/** `page` >= 1 (default 1); `limit` default 10, clamped to 1..100. */
export function parsePaging(query: Query): { page: number; limit: number; offset: number } {
  const page = Math.max(1, toInt(query.page) ?? 1);
  const limit = Math.min(100, Math.max(1, toInt(query.limit) ?? 10));
  return { page, limit, offset: (page - 1) * limit };
}

function toInt(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : null;
}

export function pagination(totalItems: number, page: number, limit: number): Pagination {
  return { totalItems, totalPages: Math.max(1, Math.ceil(totalItems / limit)), currentPage: page, pageSize: limit };
}

/** `filter` query param: a JSON-encoded object. Absent/empty -> {}. */
export function parseFilter(query: Query): Record<string, unknown> {
  const raw = query.filter;
  if (raw === undefined || raw.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError("Invalid filter.", 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new ApiError("Invalid filter.", 400);
  return parsed as Record<string, unknown>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

/** The request body as a plain object; anything else (missing, array, string, ...) is a 400. */
export function bodyObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError("Invalid request body.", 400);
  return body as Record<string, unknown>;
}

/**
 * Reads a trimmed string field. Returns `undefined` when the key is absent (or null) and not required;
 * an empty string stays "" so callers can tell "clear it" from "not sent".
 */
export function str(
  o: Record<string, unknown>,
  key: string,
  opts: { required?: boolean; max?: number; label?: string } = {}
): string | undefined {
  const label = opts.label ?? key;
  const name = label.charAt(0).toUpperCase() + label.slice(1);
  const raw = o[key];
  if (raw === undefined || raw === null) {
    if (opts.required) throw new ApiError(`${name} is required.`, 400);
    return undefined;
  }
  if (typeof raw !== "string") throw new ApiError(`${name} must be text.`, 400);
  const value = raw.trim();
  if (opts.required && value === "") throw new ApiError(`${name} is required.`, 400);
  if (opts.max !== undefined && value.length > opts.max) {
    throw new ApiError(`${name} must be ${opts.max} characters or fewer.`, 400);
  }
  return value;
}

/** Lowercase, a-z0-9 separated by single hyphens, no leading/trailing hyphen. May return "". */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** SQLSTATE of a Postgres error (e.g. "23505" unique violation, "23503" foreign key), if `err` is one. */
export function pgErrorCode(err: unknown): string | undefined {
  const code = typeof err === "object" && err !== null ? (err as { code?: unknown }).code : undefined;
  return typeof code === "string" ? code : undefined;
}

/** Maps anything thrown by a handler to an ApiError (Postgres errors by SQLSTATE code). */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const code = pgErrorCode(err);
  if (code) {
    if (code === "23505") return new ApiError("Already exists.", 409);
    if (code === "23503") return new ApiError("This item is still in use.", 409);
    // invalid text representation, value too long / out of range, bad date, check violation: the input is wrong
    if (["22P02", "22001", "22003", "22007", "22008", "23514"].includes(code)) return new ApiError("Invalid value.", 400);
  }
  return new ApiError("Something went wrong.", 500);
}
