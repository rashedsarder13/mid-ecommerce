/** Reading admin list filters from the URL (server pages) — anything unexpected is ignored. */

export type SearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZES = [10, 20, 50, 100];
export const DEFAULT_PAGE_SIZE = 10; // the backend's default page size

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function readPaging(params: SearchParams) {
  const page = Number(first(params.page));
  const limit = Number(first(params.limit));
  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    limit: PAGE_SIZES.includes(limit) ? limit : DEFAULT_PAGE_SIZE,
  };
}

export function readText(params: SearchParams, key: string, max = 100): string | undefined {
  return first(params[key])?.trim().slice(0, max) || undefined;
}

export function readChoice<T extends string>(params: SearchParams, key: string, allowed: readonly T[]): T | undefined {
  const value = first(params[key]);
  return allowed.includes(value as T) ? (value as T) : undefined;
}

export function readDate(params: SearchParams, key: string): string | undefined {
  const value = first(params[key]);
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;
}

/** True when any of these filters is set (to tell "nothing yet" apart from "nothing matches"). */
export const hasAny = (params: SearchParams, keys: string[]) => keys.some((k) => !!first(params[k]));
