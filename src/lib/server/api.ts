import "server-only";
import { cookies, headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { ACCESS_COOKIE, ADMIN_PATH_HEADER, RETRY_COOKIE, apiPrefix } from "@/lib/server/session";

export const STOREFRONT_TAG = "storefront";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

export type Pagination = { totalItems: number; totalPages: number; currentPage: number; pageSize: number };
export type ApiResult<T> = { data: T; pagination?: Pagination; message?: string };

type Query = Record<string, string | number | boolean | undefined | null>;

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  formData?: FormData;
  /** Seconds the response may be served from Next's data cache (public reads only). */
  revalidate?: number;
};

function buildUrl(path: string, query?: Query): string {
  const url = new URL(`${apiPrefix()}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function request<T>(path: string, options: RequestOptions, token?: string): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData; // fetch sets the multipart boundary itself
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const cacheOptions: RequestInit =
    options.revalidate !== undefined
      ? { next: { revalidate: options.revalidate, tags: [STOREFRONT_TAG] } }
      : { cache: "no-store" };

  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body,
      ...cacheOptions,
    });
  } catch {
    throw new ApiError("Cannot reach the backend API. Check NEXT_PUBLIC_API_BASE_URL and that the API is running.", 503);
  }

  const text = await res.text();
  let json: { data?: T; message?: string; pagination?: Pagination } = {};
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      /* non-JSON error page */
    }
  }

  if (!res.ok) {
    if (!json.message) {
      // Non-JSON error (e.g. a proxy/firewall block page) — log where it came from so it's traceable in server logs.
      console.error(`[api] ${options.method ?? "GET"} ${path} -> ${res.status} (non-JSON response)`, {
        server: res.headers.get("server"),
        cfRay: res.headers.get("cf-ray"),
        body: text.slice(0, 300),
      });
    }
    const blockedByCloudflare = !json.message && res.headers.get("server")?.toLowerCase() === "cloudflare";
    throw new ApiError(
      json.message ||
        (blockedByCloudflare
          ? `Request blocked by Cloudflare in front of the API (${res.status}). Allow this server's traffic in the API domain's Cloudflare security settings.`
          : `Request failed (${res.status})`),
      res.status
    );
  }
  return { data: json.data as T, pagination: json.pagination, message: json.message };
}

/** Storefront / public endpoints — no token, cached briefly and tagged for on-demand revalidation. */
export function publicApi<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  return request<T>(path, { revalidate: options.method && options.method !== "GET" ? undefined : 60, ...options });
}

/**
 * Admin endpoints — attaches the session's access token. If the backend rejects it (401), the session
 * is refreshed once through /admin/session and the admin comes back to the same page; a second 401
 * right after a refresh goes to the login page.
 */
export async function adminApi<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const store = await cookies();
  const token = store.get(ACCESS_COOKIE)?.value;
  const page = (await headers()).get(ADMIN_PATH_HEADER) || "/admin";
  const reauthenticate = () =>
    redirect(
      store.has(RETRY_COOKIE)
        ? `/admin/login?from=${encodeURIComponent(page)}`
        : `/admin/session?next=${encodeURIComponent(page)}`
    );
  if (!token) reauthenticate();
  try {
    return await request<T>(path, options, token);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) reauthenticate();
    throw err;
  }
}

/** Fetch every page of a paginated admin/public list (backend caps `limit` at 100). */
export async function fetchAllPages<T>(
  fetchPage: (page: number, limit: number) => Promise<ApiResult<T[]>>,
  maxPages = 20
): Promise<T[]> {
  const limit = 100;
  const first = await fetchPage(1, limit);
  const all: T[] = [...(first.data ?? [])];
  const lastPage = Math.min(first.pagination?.totalPages ?? 1, maxPages);
  if (lastPage > 1) {
    const rest = await Promise.all(
      Array.from({ length: lastPage - 1 }, (_, i) => fetchPage(i + 2, limit))
    );
    for (const res of rest) all.push(...(res.data ?? []));
  }
  return all;
}

/** Message for a failed Server Action; lets redirect() (expired session) pass through instead of being swallowed. */
export function actionError(err: unknown, fallback: string): string {
  unstable_rethrow(err);
  return err instanceof Error ? err.message : fallback;
}
