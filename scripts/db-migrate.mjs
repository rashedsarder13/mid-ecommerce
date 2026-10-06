// Applies db/migrations/*.sql in filename order. Each file runs in its own transaction and is recorded in
// schema_migrations, so running this twice is a no-op. Usage: npm run db:migrate
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPool, describeError } from "./lib/db.mjs";

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../db/migrations");
/** Serialises concurrent runs (two deploys at once): taken per transaction, released on COMMIT/ROLLBACK. */
const LOCK_KEY = 727274;

async function main() {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
  if (files.length === 0) {
    console.log(`No migration files found in ${MIGRATIONS_DIR}.`);
    return;
  }

  const pool = createPool();
  const client = await pool.connect();
  let applied = 0;
  try {
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
    );

    for (const file of files) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);
        const done = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [file]);
        if (done.rows.length > 0) {
          await client.query("COMMIT");
          console.log(`skip     ${file} (already applied)`);
          continue;
        }
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
        applied += 1;
        console.log(`applied  ${file}`);
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        err.message = `${file}: ${err.message}`;
        throw err;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }

  console.log(applied > 0 ? `Done. ${applied} migration(s) applied.` : "Database is up to date.");
}

main().catch((err) => {
  console.error(`Migration failed: ${describeError(err)}`);
  process.exitCode = 1;
});
