// Request-parameter helpers shared by the sales modules: Dhaka-day date filters and LIKE escaping.
import { ApiError, type Query } from "@/server/http";

/** The business time zone: date filters and dashboard periods are Asia/Dhaka calendar days. */
export const BUSINESS_TZ = "Asia/Dhaka";

/** Escapes LIKE wildcards so a user's `%` or `_` is matched literally (pair with `ESCAPE '\'`). */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A `YYYY-MM-DD` day (a real calendar date), or `undefined` when the param is absent. */
export function parseDay(query: Query, key: "startDate" | "endDate"): string | undefined {
  const raw = query[key]?.trim();
  if (!raw) return undefined;
  const m = DAY_RE.exec(raw);
  const valid =
    m !== null &&
    (() => {
      const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const date = new Date(Date.UTC(y, mo - 1, d));
      return y >= 1900 && date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
    })();
  if (!valid) throw new ApiError(`${key} must be a date in YYYY-MM-DD format.`, 400);
  return raw;
}

/**
 * Pushes `startDate` / `endDate` conditions (inclusive Asia/Dhaka days) onto `where` / `params`.
 * `column` is a trusted column expression such as `o.created_at`.
 */
export function addDhakaDayRange(query: Query, column: string, where: string[], params: unknown[]): void {
  const start = parseDay(query, "startDate");
  const end = parseDay(query, "endDate");
  if (start) {
    params.push(start);
    where.push(`${column} >= ($${params.length}::date)::timestamp AT TIME ZONE '${BUSINESS_TZ}'`);
  }
  if (end) {
    params.push(end);
    where.push(`${column} < (($${params.length}::date + 1))::timestamp AT TIME ZONE '${BUSINESS_TZ}'`);
  }
}
