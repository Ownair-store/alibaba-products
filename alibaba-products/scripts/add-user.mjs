// Prints the SQL that adds a sign-in account (or resets its password).
// Usage:  node scripts/add-user.mjs someone@example.com "a temporary password"
// Run the printed statement in the Neon SQL editor. The person is asked to set their own password on first sign-in.
import { randomBytes, scryptSync } from "node:crypto";

const [email, password] = process.argv.slice(2);
if (!email || !password || !/^[^@\s']+@[^@\s']+$/.test(email)) {
  console.error('Usage: node scripts/add-user.mjs someone@example.com "a temporary password"');
  process.exit(1);
}
if (password.length < 10) {
  console.error("Use at least 10 characters for the temporary password.");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = `scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`;
console.log(
  `insert into app_users (email, password_hash, must_change) values ('${email.toLowerCase()}', '${hash}', true)\n` +
    `on conflict (email) do update set password_hash = excluded.password_hash, must_change = true, failed_count = 0, locked_until = null;`,
);
