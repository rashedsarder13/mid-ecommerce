// Postgres access for the in-process API. No "server-only" import: src/proxy.ts reaches this module
// (through the session helpers), and Next's server-only marker would fail there.
//
// Driver: DATABASE_DRIVER ("neon" | "pg"); by default a host ending in ".neon.tech" uses the Neon
// serverless driver (WebSocket pool) and anything else uses node-postgres. Both expose the same Pool API.
import { neonConfig, Pool as NeonPool } from "@neondatabase/serverless";
import pg from "pg";

export type Queryable = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
};

type RawClient = {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
  release(destroy?: boolean | Error): void;
};
type RawPool = {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
  connect(): Promise<RawClient>;
  on(event: "error", listener: (err: Error) => void): unknown;
  end(): Promise<void>;
};

const globalForDb = globalThis as typeof globalThis & { __sutoraPool?: RawPool };

function chooseDriver(connectionString: string): "neon" | "pg" {
  const forced = process.env.DATABASE_DRIVER?.trim().toLowerCase();
  if (forced) {
    if (forced !== "neon" && forced !== "pg") {
      throw new Error(`DATABASE_DRIVER must be "neon" or "pg" (got "${process.env.DATABASE_DRIVER}").`);
    }
    return forced;
  }
  try {
    return new URL(connectionString).hostname.endsWith(".neon.tech") ? "neon" : "pg";
  } catch {
    return "pg";
  }
}

function createPool(): RawPool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Add your Postgres (Neon) connection string to .env.local (see .env.example).");
  }
  const options = {
    connectionString,
    max: 10,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  };

  let pool: RawPool;
  if (chooseDriver(connectionString) === "neon") {
    // Node >= 22 ships a global WebSocket, which the Neon driver uses for pooled/transactional connections.
    if (typeof WebSocket !== "undefined") neonConfig.webSocketConstructor = WebSocket;
    pool = new NeonPool(options) as unknown as RawPool;
  } else {
    pool = new pg.Pool(options) as unknown as RawPool;
  }
  // Without a listener, a connection dropped while idle would crash the process.
  pool.on("error", (err) => console.error("[db] idle client error:", err.message || err));
  return pool;
}

/** Lazy singleton, cached on globalThis so dev-mode HMR does not leak a pool per reload. */
function getPool(): RawPool {
  return (globalForDb.__sutoraPool ??= createPool());
}

function wrap(runner: { query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }> }): Queryable {
  return {
    async query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> {
      const result = await runner.query(text, params);
      return result.rows as T[];
    },
  };
}

const pooled: Queryable = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> {
    return wrap(getPool()).query<T>(text, params);
  },
};

export const db: Queryable & { one<T>(text: string, params?: unknown[]): Promise<T | null> } = {
  query: pooled.query,
  async one<T>(text: string, params?: unknown[]): Promise<T | null> {
    const rows = await pooled.query<T>(text, params);
    return rows[0] ?? null;
  },
};

/** Runs `fn` on one pooled connection inside BEGIN / COMMIT, rolling back (and always releasing) on error. */
export async function tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  let destroy = false;
  try {
    await client.query("BEGIN");
    const result = await fn(wrap(client));
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      destroy = true; // the connection is unusable: drop it instead of returning it to the pool
    }
    throw err;
  } finally {
    client.release(destroy);
  }
}

/** Closes the pool (CLI scripts and tests). A later query opens a new one. */
export async function closeDb(): Promise<void> {
  const pool = globalForDb.__sutoraPool;
  globalForDb.__sutoraPool = undefined;
  if (pool) await pool.end();
}
