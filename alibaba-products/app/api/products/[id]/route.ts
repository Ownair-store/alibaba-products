import { STAGES } from "@/lib/constants";
import { body, fail, guard, json, today, validId } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** Changes a product's sourcing stage. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const { id } = await ctx.params;
    const v = await body(req);
    if (!validId(id) || typeof v.stage !== "string" || !STAGES.includes(v.stage)) return json({ error: "invalid" }, 400);
    const ok = await g.b.updateProduct(id, { stage: v.stage, updated: today() });
    return ok ? json({ ok: true }) : json({ error: "not_found" }, 404);
  } catch (e) {
    return fail(e);
  }
}

/** Deletes one of your own typed searches. Products found by the daily scan cannot be deleted, only rejected. */
export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const { id } = await ctx.params;
    if (!validId(id)) return json({ error: "invalid" }, 400);
    const ok = await g.b.deleteRequest(id);
    return ok ? json({ ok: true }) : json({ error: "not_deletable" }, 409);
  } catch (e) {
    return fail(e);
  }
}
