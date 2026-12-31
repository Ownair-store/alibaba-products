/**
 * Sign-in for the site: email and password accounts kept in the app_users table.
 * Passwords are stored as scrypt hashes. A session is a random token in an HttpOnly cookie;
 * only its SHA-256 hash is stored in the database.
 */
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { backend, pool, ready } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const COOKIE = "ap_session";
const SESSION_DAYS = 30;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
export const MIN_PASSWORD = 10;

export type User = { id: number; email: string; mustChange: boolean };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, saltB64, keyB64] = stored.split("$");
  if (alg !== "scrypt" || !saltB64 || !keyB64) return false;
  const want = Buffer.from(keyB64, "base64");
  const got = await scrypt(password, Buffer.from(saltB64, "base64"), want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function setCookie(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

/** The signed-in user, or null. In local sample mode there is no sign-in and a stand-in user is returned. */
export async function currentUser(): Promise<User | null> {
  const b = backend();
  if (!b) return null;
  if (b.kind === "sample") return { id: 0, email: "local sample mode", mustChange: false };
  await ready(); // creates the tables on the very first request, before anyone can sign in
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { rows } = await pool().query(
    "select u.id, u.email, u.must_change from app_sessions s join app_users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()",
    [sha(token)],
  );
  if (!rows[0]) return null;
  return { id: Number(rows[0].id), email: rows[0].email, mustChange: rows[0].must_change };
}

export type LoginResult = { ok: true; user: User } | { ok: false; reason: "invalid" | "locked" };

export async function login(email: string, password: string): Promise<LoginResult> {
  await ready();
  const db = pool();
  const { rows } = await db.query("select id, email, password_hash, must_change, failed_count, locked_until from app_users where lower(email) = lower($1)", [email]);
  const u = rows[0];
  if (!u) {
    await hashPassword(password); // spend the same time whether or not the account exists
    return { ok: false, reason: "invalid" };
  }
  if (u.locked_until && new Date(u.locked_until) > new Date()) return { ok: false, reason: "locked" };
  if (!(await verifyPassword(password, u.password_hash))) {
    const fails = u.failed_count + 1;
    if (fails >= MAX_FAILS) {
      await db.query("update app_users set failed_count = 0, locked_until = now() + make_interval(mins => $2::int) where id = $1", [u.id, LOCK_MINUTES]);
      return { ok: false, reason: "locked" };
    }
    await db.query("update app_users set failed_count = $2::int where id = $1", [u.id, fails]);
    return { ok: false, reason: "invalid" };
  }
  await db.query("update app_users set failed_count = 0, locked_until = null where id = $1", [u.id]);
  await db.query("delete from app_sessions where expires_at < now()");
  const token = randomBytes(32).toString("base64url");
  await db.query("insert into app_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3::int))", [sha(token), u.id, SESSION_DAYS]);
  await setCookie(token);
  return { ok: true, user: { id: Number(u.id), email: u.email, mustChange: u.must_change } };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token && backend()?.kind === "database") {
    await ready();
    await pool().query("delete from app_sessions where token_hash = $1", [sha(token)]);
  }
  jar.delete(COOKIE);
}

/** Changes the password, signs out every other session and keeps this one. */
export async function changePassword(user: User, current: string, next: string): Promise<"ok" | "wrong" | "weak"> {
  if (next.length < MIN_PASSWORD || next === current) return "weak";
  await ready();
  const db = pool();
  const { rows } = await db.query("select password_hash from app_users where id = $1", [user.id]);
  if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) return "wrong";
  await db.query("update app_users set password_hash = $2, must_change = false where id = $1", [user.id, await hashPassword(next)]);
  const token = (await cookies()).get(COOKIE)?.value;
  await db.query("delete from app_sessions where user_id = $1 and token_hash <> $2", [user.id, token ? sha(token) : ""]);
  return "ok";
}
