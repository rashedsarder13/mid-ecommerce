// HTTP helper for courier APIs: a timeout, JSON parsing and readable errors. Upstream failures become
// ApiError 502 with the courier's own message, so the admin sees why a booking was refused.
import { ApiError } from "@/server/http";

const TIMEOUT_MS = 20_000;

/** Pulls a human message out of the many error shapes couriers use. */
export function courierMessage(json: unknown): string | null {
  if (!json || typeof json !== "object") return typeof json === "string" && json.trim() ? json.trim().slice(0, 300) : null;
  const o = json as Record<string, unknown>;
  // Field errors first ({ errors: { field: ["msg"] } }), they say what to fix.
  for (const key of ["errors", "error", "validation_errors"]) {
    const e = o[key];
    if (e && typeof e === "object") {
      for (const [field, value] of Object.entries(e as Record<string, unknown>)) {
        const msg = Array.isArray(value) ? value.find((v) => typeof v === "string") : typeof value === "string" ? value : null;
        if (msg) return `${field.replace(/_/g, " ")}: ${msg}`.slice(0, 300);
      }
    }
    if (typeof e === "string" && e.trim()) return e.trim().slice(0, 300);
  }
  for (const key of ["message", "msg", "detail"]) {
    if (typeof o[key] === "string" && (o[key] as string).trim()) return (o[key] as string).trim().slice(0, 300);
  }
  return null;
}

export async function courierFetch(
  label: string,
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? "GET",
      headers: { Accept: "application/json", ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...init.headers },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new ApiError(`${label} ${timedOut ? "did not answer in time" : "could not be reached"}. Try again in a moment.`, 502);
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text.slice(0, 300);
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new ApiError(`${label} rejected the credentials (${res.status}). Check the ${label} API keys in the environment settings.`, 502);
    }
    throw new ApiError(`${label}: ${courierMessage(json) ?? `request failed (${res.status})`}`, 502);
  }
  return json;
}

/** Narrowing helpers for courier JSON. */
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
export const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

export const env = (name: string): string => process.env[name]?.trim() ?? "";
export const missingEnv = (names: string[]): string[] => names.filter((n) => !env(n));
