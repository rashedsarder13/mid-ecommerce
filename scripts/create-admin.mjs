// Creates an admin account, or resets the password of an existing one (matched by lower(email)).
// Usage: npm run admin:create -- <email> <password> [name]
import { createPool, describeError, hashPassword } from "./lib/db.mjs";

const USAGE = 'Usage: npm run admin:create -- <email> <password> [name]\n  e.g. npm run admin:create -- admin@example.com "S3cret-pass" "Store Admin"';

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function main() {
  const [rawEmail, password, rawName] = process.argv.slice(2);
  if (!rawEmail || !password) return fail(USAGE);

  const email = rawEmail.trim().toLowerCase();
  const name = rawName?.trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(`"${rawEmail}" is not a valid email address.`);
  if (password.length < 8) return fail("The password must be at least 8 characters.");
  if (name && name.length > 100) return fail("The name must be 100 characters or fewer.");

  const passwordHash = await hashPassword(password);
  const pool = createPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT id FROM admins WHERE lower(email) = lower($1) FOR UPDATE", [email]);
    if (existing.rows.length > 0) {
      const id = existing.rows[0].id;
      await client.query(
        "UPDATE admins SET password_hash = $2, name = COALESCE($3, name), updated_at = now() WHERE id = $1",
        [id, passwordHash, name || null]
      );
      const revoked = await client.query(
        "UPDATE admin_refresh_tokens SET revoked_at = now(), revoke_reason = 'password' WHERE admin_id = $1 AND revoked_at IS NULL",
        [id]
      );
      await client.query("COMMIT");
      console.log(`Updated the existing admin ${email}: password reset, ${revoked.rowCount ?? 0} active session(s) signed out.`);
    } else {
      await client.query("INSERT INTO admins (email, name, password_hash) VALUES ($1, $2, $3)", [email, name ?? "", passwordHash]);
      await client.query("COMMIT");
      console.log(`Created admin ${email}.`);
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => fail(`Could not create the admin: ${describeError(err)}`));
