import { login } from "@/lib/server/auth";
import { backend } from "@/lib/server/db";
import { NO_DB, body, fail, json, sameOrigin, str } from "@/lib/server/http";

export async function POST(req: Request) {
  try {
    const b = backend();
    if (!b) return NO_DB();
    if (!sameOrigin(req)) return json({ error: "bad_origin" }, 403);
    if (b.kind === "sample") return json({ ok: true });
    const v = await body(req);
    const email = str(v.email, 200);
    const password = typeof v.password === "string" ? v.password.slice(0, 200) : "";
    if (!email || !password) return json({ error: "invalid" }, 400);
    const r = await login(email, password);
    if (!r.ok) return json({ error: r.reason }, r.reason === "locked" ? 429 : 401);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
