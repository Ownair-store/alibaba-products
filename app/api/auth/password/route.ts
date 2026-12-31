import { changePassword } from "@/lib/server/auth";
import { body, fail, guard, json } from "@/lib/server/http";

export async function POST(req: Request) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    if (g.b.kind === "sample") return json({ error: "sample" }, 400);
    const v = await body(req);
    const current = typeof v.current === "string" ? v.current.slice(0, 200) : "";
    const next = typeof v.next === "string" ? v.next.slice(0, 200) : "";
    const r = await changePassword(g.user, current, next);
    if (r !== "ok") return json({ error: r }, 400);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
