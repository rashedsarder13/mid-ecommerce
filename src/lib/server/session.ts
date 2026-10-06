/**
 * Admin session helpers shared by the proxy, the session route and server code.
 * The backend issues a short-lived JWT access token and a rotating refresh
 * token; both live in httpOnly cookies. No secret is needed here — the
 * backend verifies every token itself.
 *
 * Rotation is strict on the backend: each refresh token works once, and presenting
 * an already-used one revokes *every* session of that admin. So refreshes must never
 * run in parallel or on requests whose response may be dropped (prefetches). While an
 * admin page is open, <SessionKeeper /> refreshes ahead of expiry through
 * `/admin/session`; the proxy only refreshes when a page is opened with an expired token.
 */

export const ACCESS_COOKIE = "weavers_admin_access";
export const REFRESH_COOKIE = "weavers_admin_refresh";
/**
 * "<expiresAt>:<lifetime>" in seconds, measured on this server's clock when the token arrived
 * (not the backend's `exp`), so a clock difference between the two machines cannot make us
 * trust a token the backend already rejects. Not secret; the backend still verifies every token.
 */
export const EXPIRY_COOKIE = "weavers_admin_exp";
/** Set for a few seconds after a 401-triggered refresh, so a token the backend still rejects cannot loop. */
export const RETRY_COOKIE = "weavers_admin_retry";

/** Set by the proxy: the admin page being rendered, so server code can return to it after re-authenticating. */
export const ADMIN_PATH_HEADER = "x-admin-path";

const REFRESH_MAX_AGE = 60 * 60 * 24 * 30; // matches the backend's default JWT_REFRESH_TTL_DAYS
const DEFAULT_LIFETIME = 15 * 60; // the backend's default JWT_ACCESS_EXPIRES_IN

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(Math.round(n), min), max);
/** The proxy refreshes when less than this is left. */
export const proxyMargin = (lifetime: number) => clamp(lifetime * 0.1, 5, 30);
/** SessionKeeper refreshes this long before expiry — well before the proxy would. */
export const keeperLead = (lifetime: number) => clamp(lifetime * 0.2, 10, 120);

export type TokenPair = { accessToken: string; refreshToken: string };

export function apiBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL is not set. Point it at the backend, e.g. https://weavers-api.taghyeer.ai/api (see .env.example).");
  }
  return base.replace(/\/+$/, "");
}

export function apiPrefix(): string {
  return `${apiBaseUrl()}/v1/${process.env.API_SERVICE_NAME || "ecommerce"}-svc`;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** `iat` / `exp` claims of a JWT (no signature check). */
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
  return DEFAULT_LIFETIME;
}

export type SessionState = { hasAccess: boolean; secondsLeft: number; lifetime: number };

/** Remaining access-token time, from the session cookies (pass a cookie getter). */
export function sessionState(get: (name: string) => string | undefined): SessionState {
  const access = get(ACCESS_COOKIE);
  const [expiresAt, lifetime] = (get(EXPIRY_COOKIE) ?? "").split(":").map(Number);
  if (!access) return { hasAccess: false, secondsLeft: -Infinity, lifetime: lifetime > 0 ? lifetime : DEFAULT_LIFETIME };
  if (expiresAt > 0) return { hasAccess: true, secondsLeft: expiresAt - nowSeconds(), lifetime: lifetime > 0 ? lifetime : DEFAULT_LIFETIME };
  // Sessions from before the expiry cookie: fall back to the token's own `exp`.
  const exp = jwtClaims(access)?.exp;
  return { hasAccess: true, secondsLeft: typeof exp === "number" ? exp - nowSeconds() : -Infinity, lifetime: DEFAULT_LIFETIME };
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

export function refreshCookieMaxAge(): number {
  return REFRESH_MAX_AGE;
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

export async function backendLogin(email: string, password: string): Promise<LoginResult> {
  let res: Response;
  try {
    res = await fetch(`${apiPrefix()}/public/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
  } catch {
    return { ok: false, error: "Cannot reach the backend. Check NEXT_PUBLIC_API_BASE_URL and that the API is running." };
  }
  const json = (await res.json().catch(() => ({}))) as { message?: string; data?: Partial<TokenPair> };
  if (!res.ok) {
    return { ok: false, error: res.status === 401 ? "Invalid email or password." : json.message || "Login failed." };
  }
  if (!json.data?.accessToken || !json.data.refreshToken) {
    return { ok: false, error: "Unexpected response from the backend." };
  }
  return { ok: true, tokens: { accessToken: json.data.accessToken, refreshToken: json.data.refreshToken } };
}

/**
 * - `invalid`: the backend rejected the refresh token (expired, revoked, unknown) — the session is over.
 * - `unavailable`: the backend could not be reached or failed — keep the cookies and try again later.
 */
export type RefreshResult = { ok: true; tokens: TokenPair } | { ok: false; reason: "invalid" | "unavailable" };

async function requestRefresh(refreshToken: string): Promise<RefreshResult> {
  let res: Response;
  try {
    res = await fetch(`${apiPrefix()}/public/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
  } catch (err) {
    console.warn("[auth] refresh failed: backend unreachable -", err instanceof Error ? err.message : err);
    return { ok: false, reason: "unavailable" };
  }
  const text = await res.text();
  let json: { message?: string; data?: Partial<TokenPair> } = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON (proxy/firewall page) */
  }
  if (!res.ok) {
    // A Cloudflare block page is also a 403, but it is not JSON from the API — treat that as unavailable.
    const fromApi = (res.headers.get("content-type") ?? "").includes("application/json");
    const invalid = res.status === 401 || (fromApi && (res.status === 400 || res.status === 403));
    console.warn(
      `[auth] refresh failed: ${res.status} ${json.message ?? text.slice(0, 120)} -> ${invalid ? "session ended" : "will retry"}`
    );
    return { ok: false, reason: invalid ? "invalid" : "unavailable" };
  }
  if (!json.data?.accessToken || !json.data.refreshToken) {
    console.warn("[auth] refresh failed: response has no token pair -", text.slice(0, 200));
    return { ok: false, reason: "unavailable" };
  }
  return { ok: true, tokens: { accessToken: json.data.accessToken, refreshToken: json.data.refreshToken } };
}

// Requests that still carry the old refresh token (sent before the browser stored the new one) get the
// pair that token was already exchanged for, instead of replaying it and revoking every session.
const ROTATION_GRACE_MS = 60_000;
const rotations = new Map<string, Promise<RefreshResult>>();

export function backendRefresh(refreshToken: string): Promise<RefreshResult> {
  const existing = rotations.get(refreshToken);
  if (existing) return existing;
  const promise = requestRefresh(refreshToken).then((result) => {
    // Only successful rotations are remembered; failures may be retried right away.
    if (result.ok) setTimeout(() => rotations.delete(refreshToken), ROTATION_GRACE_MS);
    else rotations.delete(refreshToken);
    return result;
  });
  rotations.set(refreshToken, promise);
  return promise;
}
