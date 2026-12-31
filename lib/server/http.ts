import { NextResponse } from "next/server";
import { currentUser, type User } from "./auth";
import { backend, type Backend } from "./db";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const NO_DB = () => json({ error: "no_database", message: "The database is not connected to this site yet." }, 503);

/** Requests that change data must come from this site's own pages. */
export function sameOrigin(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

/** Checks database, origin and sign-in. Returns the backend and user, or the response to send back. */
export async function guard(req: Request): Promise<{ b: Backend; user: User } | NextResponse> {
  const b = backend();
  if (!b) return NO_DB();
  if (!sameOrigin(req)) return json({ error: "bad_origin" }, 403);
  const user = await currentUser();
  if (!user) return json({ error: "signed_out" }, 401);
  return { b, user };
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const v = await req.json();
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const validId = (id: string) => /^[a-z0-9][a-z0-9-]{0,99}$/.test(id);

export function today() {
  // India date, since the panel's dates follow the daily scan
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function fail(e: unknown) {
  console.error(e);
  return json({ error: "server_error", message: "Something went wrong on the server." }, 500);
}
