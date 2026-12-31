import { logout } from "@/lib/server/auth";
import { fail, json, sameOrigin } from "@/lib/server/http";

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return json({ error: "bad_origin" }, 403);
    await logout();
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
