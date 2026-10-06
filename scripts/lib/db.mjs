// Shared helpers for the CLI scripts (db:migrate, db:seed, admin:create).
// Keep the driver selection and the password hash format in sync with src/server/db.ts and
// src/server/auth/password.ts.
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";
import { neonConfig, Pool as NeonPool } from "@neondatabase/serverless";

const scryptAsync = promisify(scrypt);

/** scrypt parameters of the stored hash: `scrypt$N$r$p$<saltB64>$<hashB64>`. */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64, saltBytes: 16 };

/** `neon` | `pg`. DATABASE_DRIVER wins; otherwise a `*.neon.tech` host means Neon, anything else plain pg. */
export function chooseDriver(connectionString, explicit = process.env.DATABASE_DRIVER) {
  const forced = explicit?.trim().toLowerCase();
  if (forced) {
    if (forced !== "neon" && forced !== "pg") {
      throw new Error(`DATABASE_DRIVER must be "neon" or "pg" (got "${explicit}").`);
    }
    return forced;
  }
  try {
    return new URL(connectionString).hostname.endsWith(".neon.tech") ? "neon" : "pg";
  } catch {
    return "pg";
  }
}

/** Creates a connection pool from DATABASE_URL. The caller owns it and must `await pool.end()`. */
export function createPool() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Put it in .env.local (see .env.example) or pass it inline, e.g.\n" +
        "  DATABASE_URL=postgres://user:password@localhost/sutora npm run db:migrate"
    );
  }

  const driver = chooseDriver(connectionString);
  let pool;
  if (driver === "neon") {
    if (typeof WebSocket === "undefined") {
      throw new Error("The Neon driver needs the global WebSocket (Node >= 22). Upgrade Node or set DATABASE_DRIVER=pg.");
    }
    neonConfig.webSocketConstructor = WebSocket;
    pool = new NeonPool({ connectionString, max: 2 });
  } else {
    pool = new pg.Pool({ connectionString, max: 2 });
  }
  // An idle client dropped by the server must not crash the script.
  pool.on("error", (err) => console.error("[db] idle client error:", err.message || err));
  return pool;
}

/** Hashes a password in the shared format (verified by src/server/auth/password.ts). */
export async function hashPassword(plain) {
  const salt = randomBytes(SCRYPT.saltBytes);
  const hash = await scryptAsync(plain, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), hash.toString("base64")].join("$");
}

/** A readable message for any error (connection failures arrive as AggregateErrors with an empty message). */
export function describeError(err) {
  if (!err) return "unknown error";
  if (err.message) return err.message;
  const inner = Array.isArray(err.errors) ? err.errors.find((e) => e?.message) : null;
  return inner?.message ?? err.code ?? String(err);
}
