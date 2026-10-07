/**
 * Admin session helpers shared by the proxy, the session route and server code.
 * Sign-in issues a short-lived JWT access token and a rotating refresh token (see src/server/auth/tokens.ts);
 * both live in httpOnly cookies. The proxy only looks at cookie presence and expiry — every admin API call
 * verifies the access token's signature itself (see src/server/router.ts).
 *
 * Rotation is strict: each refresh token works once, and re-presenting an old, already-used one revokes
 * every session of that admin. The server tolerates a short reuse interval (a refresh that lost the race
 * or whose response was dropped still gets a pair), but refreshes should not run in parallel. While an
 * admin page is open, <SessionKeeper /> refreshes ahead of expiry through `/admin/session`; the proxy only
 * refreshes when a page is opened with an expired token.
 *
 * No "server-only" import: src/proxy.ts uses these helpers.
 */
import { login, refresh } from "@/server/modules/auth";
import { accessTtlSeconds, refreshTtlDays, type TokenPair } from "@/server/auth/tokens";
import { ApiError } from "@/server/http";

export type { TokenPair };

export const ACCESS_COOKIE = "sutora_admin_access";
export const REFRESH_COOKIE = "sutora_admin_refresh";
/**
 * "<expiresAt>:<lifetime>" in seconds, measured on this server's clock when the token was issued
 * (not the token's own `exp`), so the browser-side schedule never depends on another machine's clock.
 * Not secret; the access token is still verified on every API call.
 */
export const EXPIRY_COOKIE = "sutora_admin_exp";
/** Set for a few seconds after a 401-triggered refresh, so a token the API still rejects cannot loop. */
export const RETRY_COOKIE = "sutora_admin_retry";

/** Set by the proxy: the admin page being rendered, so server code can return to it after re-authenticating. */
export const ADMIN_PATH_HEADER = "x-admin-path";

/** Lifetime assumed when a session has no expiry cookie (the configured access-token TTL). */
const defaultLifetime = () => accessTtlSeconds();

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(Math.round(n), min), max);
/** The proxy refreshes when less than this is left. */
export const proxyMargin = (lifetime: number) => clamp(lifetime * 0.1, 5, 30);
/** SessionKeeper refreshes this long before expiry — well before the proxy would. */
export const keeperLead = (lifetime: number) => clamp(lifetime * 0.2, 10, 120);

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** `iat` / `exp` claims of a JWT (no signature check — this only schedules refreshes). */
function jwtClaims(token: string | undefined | null): { iat?: number; exp?: number } | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

/** How long a freshly issued access token is valid, from its own claims (independent of clocks). */
function tokenLifetime(token: string): number {
  const { iat, exp } = jwtClaims(token) ?? {};
  if (typeof exp === "number" && typeof iat === "number" && exp > iat) return exp - iat;
  if (typeof exp === "number" && exp > nowSeconds()) return exp - nowSeconds();
  return defaultLifetime();
}

export type SessionState = { hasAccess: boolean; secondsLeft: number; lifetime: number };

/** Remaining access-token time, from the session cookies (pass a cookie getter). */
export function sessionState(get: (name: string) => string | undefined): SessionState {
  const access = get(ACCESS_COOKIE);
  const [expiresAt, lifetime] = (get(EXPIRY_COOKIE) ?? "").split(":").map(Number);
  const assumed = defaultLifetime();
  if (!access) return { hasAccess: false, secondsLeft: -Infinity, lifetime: lifetime > 0 ? lifetime : assumed };
  if (expiresAt > 0) return { hasAccess: true, secondsLeft: expiresAt - nowSeconds(), lifetime: lifetime > 0 ? lifetime : assumed };
  // No expiry cookie: fall back to the token's own `exp`.
  const exp = jwtClaims(access)?.exp;
  return { hasAccess: true, secondsLeft: typeof exp === "number" ? exp - nowSeconds() : -Infinity, lifetime: assumed };
}

export function sessionCookieOptions(maxAge: number, httpOnly = true) {
  return {
    httpOnly,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/** The refresh cookie lives as long as a refresh token is valid. */
export function refreshCookieMaxAge(): number {
  return refreshTtlDays() * 24 * 60 * 60;
}

/** Anything with a Next-style `cookies.set/delete` (response cookies, `cookies()` in actions/route handlers). */
type CookieJar = {
  set: (name: string, value: string, options: ReturnType<typeof sessionCookieOptions>) => unknown;
  delete: (name: string) => unknown;
};

/** Stores a freshly issued token pair (plus its expiry) on a response or the action's cookie store. Returns its lifetime. */
export function writeSessionCookies(jar: CookieJar, tokens: TokenPair): number {
  const lifetime = tokenLifetime(tokens.accessToken);
  jar.set(ACCESS_COOKIE, tokens.accessToken, sessionCookieOptions(lifetime));
  jar.set(REFRESH_COOKIE, tokens.refreshToken, sessionCookieOptions(refreshCookieMaxAge()));
  jar.set(EXPIRY_COOKIE, `${nowSeconds() + lifetime}:${lifetime}`, sessionCookieOptions(refreshCookieMaxAge(), false));
  return lifetime;
}

export function clearSessionCookies(jar: CookieJar) {
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  jar.delete(EXPIRY_COOKIE);
  jar.delete(RETRY_COOKIE);
}

export type LoginResult = { ok: true; tokens: TokenPair } | { ok: false; error: string };

export async function backendLogin(email: string, password: string, ip?: string): Promise<LoginResult> {
  try {
    return { ok: true, tokens: await login(email, password, ip) };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: err.status === 401 ? "Invalid email or password." : err.message || "Login failed." };
    }
    // Not an API error: the database is unreachable, a migration is missing, ...
    console.error("[auth] login failed:", err);
    return { ok: false, error: "Sign-in is unavailable right now. Please try again shortly." };
  }
}

/**
 * - `invalid`: the refresh token was rejected (expired, revoked, unknown) — the session is over.
 * - `unavailable`: the server could not answer (database down, misconfiguration) — keep the cookies and try again later.
 */
export type RefreshResult = { ok: true; tokens: TokenPair } | { ok: false; reason: "invalid" | "unavailable" };

async function requestRefresh(refreshToken: string): Promise<RefreshResult> {
  try {
    return { ok: true, tokens: await refresh(refreshToken) };
  } catch (err) {
    const invalid = err instanceof ApiError && (err.status === 400 || err.status === 401 || err.status === 403);
    console.warn(
      `[auth] refresh failed: ${err instanceof Error ? err.message : err} -> ${invalid ? "session ended" : "will retry"}`
    );
    return { ok: false, reason: invalid ? "invalid" : "unavailable" };
  }
}

// Requests that still carry the old refresh token (sent before the browser stored the new one) get the
// pair that token was already exchanged for, instead of replaying it.
const ROTATION_GRACE_MS = 60_000;
const rotations = new Map<string, Promise<RefreshResult>>();

export function backendRefresh(refreshToken: string): Promise<RefreshResult> {
  const existing = rotations.get(refreshToken);
  if (existing) return existing;
  const promise = requestRefresh(refreshToken).then((result) => {
    // Only successful rotations are remembered; failures may be retried right away.
    if (result.ok) {
      const timer = setTimeout(() => rotations.delete(refreshToken), ROTATION_GRACE_MS);
      (timer as { unref?: () => void }).unref?.(); // never keep a process alive just for this
    } else rotations.delete(refreshToken);
    return result;
  });
  rotations.set(refreshToken, promise);
  return promise;
}
