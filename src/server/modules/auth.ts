// Admin authentication endpoints, plus plain functions for the Next-side session helpers
// (src/lib/server/session.ts). No "server-only" import: src/proxy.ts reaches this module.
import { hashPassword, verifyDummyPassword, verifyPassword } from "@/server/auth/password";
import { issueTokenPair, revokeAllForAdmin, revokeRefreshToken, rotateRefreshToken, type TokenPair } from "@/server/auth/tokens";
import { db, tx } from "@/server/db";
import { ApiError, bodyObject, type Route } from "@/server/http";
import { clearRateLimit, hitRateLimit, isRateLimited } from "@/server/rate-limit";

const INVALID_CREDENTIALS = "Invalid email or password.";
const MAX_PASSWORD_LENGTH = 256;
const MIN_NEW_PASSWORD_LENGTH = 8;
const TOO_MANY_LOGINS = "Too many login attempts. Please try again in a few minutes.";
const LOGIN_PER_EMAIL = { limit: 10, windowSeconds: 15 * 60 };
const LOGIN_PER_IP = { limit: 50, windowSeconds: 15 * 60 };

/**
 * Exchanges email + password for a token pair. Wrong credentials -> 401 (identical for unknown email and wrong password).
 * Failed attempts are rate limited per ip + email and per ip (429); a success clears the ip + email count.
 */
export async function login(email: string, password: string, ip = "unknown"): Promise<TokenPair> {
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    throw new ApiError("Email and password are required.", 400);
  }
  const emailKey = `${ip}|${email.trim().toLowerCase()}`;
  if ((await isRateLimited("login-email", emailKey, LOGIN_PER_EMAIL)) || (await isRateLimited("login-ip", ip, LOGIN_PER_IP))) {
    throw new ApiError(TOO_MANY_LOGINS, 429);
  }
  const fail = async () => {
    await Promise.all([hitRateLimit("login-email", emailKey, LOGIN_PER_EMAIL), hitRateLimit("login-ip", ip, LOGIN_PER_IP)]);
    return new ApiError(INVALID_CREDENTIALS, 401);
  };
  const admin = await db.one<{ id: string; email: string; password_hash: string }>(
    "SELECT id, email, password_hash FROM admins WHERE lower(email) = lower($1)",
    [email.trim()]
  );
  if (password.length > MAX_PASSWORD_LENGTH) throw await fail(); // no account has one this long
  if (!admin) {
    await verifyDummyPassword(password); // same hashing time as a real account, so timing does not reveal which emails exist
    throw await fail();
  }
  if (!(await verifyPassword(password, admin.password_hash))) throw await fail();
  await clearRateLimit("login-email", emailKey);
  return issueTokenPair({ id: admin.id, email: admin.email });
}

/** Rotates a refresh token. 401 when it is unknown, expired or was reused. */
export function refresh(token: string): Promise<TokenPair> {
  return rotateRefreshToken(token);
}

/** Revokes a refresh token. Never fails for an unknown token. */
export function logout(token: string): Promise<void> {
  return revokeRefreshToken(token);
}

function stringField(o: Record<string, unknown>, key: string): string {
  const v = o[key];
  return typeof v === "string" ? v : "";
}

export const routes: Route[] = [
  {
    method: "POST",
    pattern: "/public/auth/login",
    auth: "public",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      const tokens = await login(stringField(body, "email"), stringField(body, "password"), ctx.ip);
      return { data: tokens };
    },
  },
  {
    method: "POST",
    pattern: "/public/auth/refresh",
    auth: "public",
    async handler(ctx) {
      const refreshToken = stringField(bodyObject(ctx.body), "refreshToken");
      if (!refreshToken) throw new ApiError("Refresh token is required.", 400);
      return { data: await refresh(refreshToken) };
    },
  },
  {
    method: "POST",
    pattern: "/public/auth/logout",
    auth: "public",
    async handler(ctx) {
      const body = ctx.body && typeof ctx.body === "object" && !Array.isArray(ctx.body) ? (ctx.body as Record<string, unknown>) : {};
      await logout(stringField(body, "refreshToken"));
      return { message: "Signed out." };
    },
  },
  {
    method: "PATCH",
    pattern: "/admin-app/auth/change-password",
    auth: "admin",
    async handler(ctx) {
      const body = bodyObject(ctx.body);
      const oldPassword = stringField(body, "oldPassword");
      const newPassword = stringField(body, "newPassword");
      if (!oldPassword || !newPassword) throw new ApiError("Current and new password are required.", 400);
      if (newPassword.length < MIN_NEW_PASSWORD_LENGTH) throw new ApiError("New password must be at least 8 characters.", 400);
      if (newPassword.length > MAX_PASSWORD_LENGTH) throw new ApiError(`New password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`, 400);

      const adminId = ctx.admin!.id;
      const admin = await db.one<{ password_hash: string }>("SELECT password_hash FROM admins WHERE id = $1", [adminId]);
      if (!admin) throw new ApiError("Unauthorized", 401); // the account was removed: the session is over
      if (oldPassword.length > MAX_PASSWORD_LENGTH || !(await verifyPassword(oldPassword, admin.password_hash))) {
        throw new ApiError("Current password is incorrect.", 400);
      }
      if (newPassword === oldPassword) throw new ApiError("New password must be different from the current one.", 400);

      const passwordHash = await hashPassword(newPassword);
      await tx(async (q) => {
        await q.query("UPDATE admins SET password_hash = $2, updated_at = now() WHERE id = $1", [adminId, passwordHash]);
        await revokeAllForAdmin(adminId, "password", q);
      });
      return { message: "Password changed. Please sign in again." };
    },
  },
];
