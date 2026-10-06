// Admin session tokens.
//  - Access token: short-lived HS256 JWT (`jose`), verified statelessly (signature + exp).
//  - Refresh token: random 32 bytes (base64url), stored only as a sha256 hash in admin_refresh_tokens.
//    Strictly rotating, with a short reuse interval so concurrent refreshes (proxy, route, other tabs) all
//    succeed, and reuse detection: presenting an old, already-rotated token revokes the admin's sessions.
// No "server-only" import: src/proxy.ts reaches this module.
import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { db, tx, type Queryable } from "@/server/db";
import { ApiError, isUuid, type AdminPrincipal } from "@/server/http";

export type TokenPair = { accessToken: string; refreshToken: string };
export type RevokeReason = "rotated" | "logout" | "password" | "reuse";

/** A token rotated less than this long ago may be presented again and gets a fresh pair (no global revoke). */
export const REUSE_INTERVAL_SECONDS = 60;

const DEFAULT_ACCESS_TTL_SECONDS = 900;
const DEFAULT_REFRESH_TTL_DAYS = 30;
const MIN_SECRET_LENGTH = 32;

function positiveInt(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function accessTtlSeconds(): number {
  return positiveInt(process.env.JWT_ACCESS_TTL_SECONDS, DEFAULT_ACCESS_TTL_SECONDS);
}

export function refreshTtlDays(): number {
  return positiveInt(process.env.JWT_REFRESH_TTL_DAYS, DEFAULT_REFRESH_TTL_DAYS);
}

/** A missing/short secret is a server misconfiguration: a 500, never a 401 ("session expired"). */
function secretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET ?? "";
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new ApiError(
      `Server configuration error: JWT_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters (see .env.example).`,
      500
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signAccessToken(admin: AdminPrincipal): Promise<string> {
  const key = secretKey();
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email: admin.email, typ: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(admin.id)
    .setIssuedAt(now)
    .setExpirationTime(now + accessTtlSeconds())
    .sign(key);
}

/** The admin an access token belongs to, or null when it is missing, malformed, tampered with or expired. */
export async function verifyAccessToken(token: string | null | undefined): Promise<AdminPrincipal | null> {
  if (!token) return null;
  const key = secretKey(); // configuration errors propagate (500) instead of looking like a bad token
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    if (payload.typ !== "access" || !isUuid(payload.sub) || typeof payload.email !== "string") return null;
    return { id: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Inserts a new refresh token for the admin and returns the raw value (only its hash is stored). */
async function insertRefreshToken(q: Queryable, adminId: string): Promise<string> {
  const raw = randomBytes(32).toString("base64url");
  await q.query(
    "INSERT INTO admin_refresh_tokens (admin_id, token_hash, expires_at) VALUES ($1, $2, now() + make_interval(days => $3::int))",
    [adminId, hashToken(raw), refreshTtlDays()]
  );
  return raw;
}

/** A new access + refresh token for the admin (login). Also prunes the admin's long-expired tokens. */
export async function issueTokenPair(admin: AdminPrincipal): Promise<TokenPair> {
  const accessToken = await signAccessToken(admin);
  const refreshToken = await tx(async (q) => {
    await q.query("DELETE FROM admin_refresh_tokens WHERE admin_id = $1 AND expires_at < now() - interval '1 day'", [admin.id]);
    return insertRefreshToken(q, admin.id);
  });
  return { accessToken, refreshToken };
}

type RefreshRow = {
  id: string;
  admin_id: string;
  email: string;
  revoked: boolean;
  revoke_reason: string | null;
  expired: boolean;
  within_reuse_interval: boolean;
};

/**
 * Trades a refresh token for a new pair and retires the presented one.
 *  - unknown / expired -> 401
 *  - already rotated less than REUSE_INTERVAL_SECONDS ago -> a fresh pair (the caller lost the response or raced)
 *  - rotated earlier than that -> theft is assumed: every refresh token of the admin is revoked, 401
 *  - revoked by logout / password change / earlier reuse detection -> plain 401 (the session is just dead)
 */
export async function rotateRefreshToken(refreshToken: string): Promise<TokenPair> {
  const invalid = () => new ApiError("Invalid or expired refresh token.", 401);
  secretKey(); // fail on a misconfiguration before a token is retired, not after
  if (!refreshToken || refreshToken.length > 200) throw invalid();

  const outcome = await tx<{ admin: AdminPrincipal; refreshToken: string } | "invalid">(async (q) => {
    const rows = await q.query<RefreshRow>(
      `SELECT t.id, t.admin_id, a.email,
              (t.revoked_at IS NOT NULL) AS revoked,
              t.revoke_reason,
              (t.expires_at <= now()) AS expired,
              COALESCE(t.revoked_at > now() - make_interval(secs => $2::int), false) AS within_reuse_interval
         FROM admin_refresh_tokens t
         JOIN admins a ON a.id = t.admin_id
        WHERE t.token_hash = $1
        FOR UPDATE OF t`,
      [hashToken(refreshToken), REUSE_INTERVAL_SECONDS]
    );
    const row = rows[0];
    if (!row || row.expired) return "invalid";

    const admin = { id: row.admin_id, email: row.email };
    if (!row.revoked) {
      await q.query("UPDATE admin_refresh_tokens SET revoked_at = now(), revoke_reason = 'rotated' WHERE id = $1", [row.id]);
      return { admin, refreshToken: await insertRefreshToken(q, admin.id) };
    }
    if (row.revoke_reason === "rotated") {
      if (row.within_reuse_interval) return { admin, refreshToken: await insertRefreshToken(q, admin.id) };
      await revokeAllForAdmin(admin.id, "reuse", q);
    }
    return "invalid";
  });

  if (outcome === "invalid") throw invalid();
  return { accessToken: await signAccessToken(outcome.admin), refreshToken: outcome.refreshToken };
}

/** Revokes one refresh token (logout). Unknown or already revoked tokens are ignored. */
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  if (!refreshToken) return;
  await db.query(
    "UPDATE admin_refresh_tokens SET revoked_at = now(), revoke_reason = 'logout' WHERE token_hash = $1 AND revoked_at IS NULL",
    [hashToken(refreshToken)]
  );
}

/** Revokes every still-active refresh token of an admin. */
export async function revokeAllForAdmin(adminId: string, reason: RevokeReason, q: Queryable = db): Promise<void> {
  await q.query("UPDATE admin_refresh_tokens SET revoked_at = now(), revoke_reason = $2 WHERE admin_id = $1 AND revoked_at IS NULL", [
    adminId,
    reason,
  ]);
}
