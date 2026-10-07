// DB-backed sliding-window rate limiting. Keys (IPs, emails) are stored hashed, like the chat's IP hashes.
// No "server-only" import, like the rest of src/server.
import { hashIp } from "@/server/chat/service";
import { db } from "@/server/db";

export type RateLimit = { limit: number; windowSeconds: number };

const keyHash = (key: string) => hashIp(key) as string;

async function count(bucket: string, key: string, windowSeconds: number): Promise<number> {
  const row = await db.one<{ n: number }>(
    `SELECT count(*)::int AS n FROM rate_limit_events
      WHERE bucket = $1 AND key_hash = $2 AND created_at > now() - make_interval(secs => $3)`,
    [bucket, keyHash(key), windowSeconds]
  );
  return row?.n ?? 0;
}

/** True when the key has already used up its allowance (records nothing). */
export async function isRateLimited(bucket: string, key: string, { limit, windowSeconds }: RateLimit): Promise<boolean> {
  return (await count(bucket, key, windowSeconds)) >= limit;
}

/** Records one event; true when the events in the window now exceed `limit`. */
export async function hitRateLimit(bucket: string, key: string, { limit, windowSeconds }: RateLimit): Promise<boolean> {
  await db.query("INSERT INTO rate_limit_events (bucket, key_hash) VALUES ($1, $2)", [bucket, keyHash(key)]);
  if (Math.random() < 0.01) {
    db.query("DELETE FROM rate_limit_events WHERE created_at < now() - interval '1 day'").catch(() => {});
  }
  return (await count(bucket, key, windowSeconds)) > limit;
}

export async function clearRateLimit(bucket: string, key: string): Promise<void> {
  await db.query("DELETE FROM rate_limit_events WHERE bucket = $1 AND key_hash = $2", [bucket, keyHash(key)]);
}
