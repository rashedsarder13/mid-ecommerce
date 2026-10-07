import "server-only";
import { unstable_cache } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { requestIp } from "@/lib/server/client-ip";
import { ACCESS_COOKIE, ADMIN_PATH_HEADER, RETRY_COOKIE } from "@/lib/server/session";
import { ApiError, type Pagination } from "@/server/http";
import { dispatch, type DispatchResult } from "@/server/router";

export { ApiError };
export type { Pagination };

export const STOREFRONT_TAG = "storefront";

export type ApiResult<T> = { data: T; pagination?: Pagination; message?: string };

type Query = Record<string, string | number | boolean | undefined | null>;

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  formData?: FormData;
  /** Public reads only: 0 skips the data cache (for personal data); anything else uses the default 60 s. */
  revalidate?: number;
};

/** Seconds a public read may be served from Next's data cache before it is refreshed. */
const PUBLIC_REVALIDATE_SECONDS = 60;

/** Turns a dispatched response into a result, or throws the ApiError its status stands for. */
function unwrap<T>(res: DispatchResult): ApiResult<T> {
  if (res.status < 200 || res.status >= 300) {
    throw new ApiError(res.json.message || `Request failed (${res.status})`, res.status);
  }
  return { data: res.json.data as T, pagination: res.json.pagination, message: res.json.message };
}

async function request<T>(path: string, options: RequestOptions, token?: string): Promise<ApiResult<T>> {
  const res = await dispatch({
    method: options.method ?? "GET",
    path,
    query: options.query,
    body: options.body,
    formData: options.formData,
    token,
    ip: await requestIp(),
  });
  return unwrap<T>(res);
}

/**
 * Public GETs go through the data cache: key = path + the sorted query, 60 s, tagged for on-demand
 * revalidation. Defined once at module level — `unstable_cache` must not be recreated per request.
 * A 5xx throws from inside, so a failure is never cached; 2xx and 4xx (e.g. a 404) are.
 */
const cachedPublicGet = unstable_cache(
  async (path: string, queryKey: string): Promise<DispatchResult> => {
    const res = await dispatch({ path, query: Object.fromEntries(JSON.parse(queryKey) as [string, string][]) });
    if (res.status >= 500) throw new ApiError(res.json.message || `Request failed (${res.status})`, res.status);
    return res;
  },
  ["storefront-api"],
  { revalidate: PUBLIC_REVALIDATE_SECONDS, tags: [STOREFRONT_TAG] }
);

/** Stable cache key for a query: non-empty values only, sorted by name. */
function queryKey(query: Query | undefined): string {
  const entries = Object.entries(query ?? {})
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]): [string, string] => [key, String(value)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(entries);
}

/** Storefront / public endpoints — no token; GETs are cached briefly and tagged for on-demand revalidation. */
export async function publicApi<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const isRead = !options.method || options.method === "GET";
  if (!isRead || options.revalidate === 0) return request<T>(path, options);
  return unwrap<T>(await cachedPublicGet(path, queryKey(options.query)));
}

/**
 * Admin endpoints — attaches the session's access token. If it is rejected (401), the session is
 * refreshed once through /admin/session and the admin comes back to the same page; a second 401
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

/** Fetch every page of a paginated admin/public list (`limit` is capped at 100). */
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
