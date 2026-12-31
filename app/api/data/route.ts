import { fail, guard, json } from "@/lib/server/http";
import { mailReady } from "@/lib/server/mail";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const d = await g.b.load();
    return json({ mode: g.b.kind, mail: mailReady(), user: { email: g.user.email, mustChange: g.user.mustChange }, ...d });
  } catch (e) {
    return fail(e);
  }
}
