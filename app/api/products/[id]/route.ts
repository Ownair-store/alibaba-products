import { STAGES } from "@/lib/constants";
import { body, fail, guard, json, today, validId } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** Changes a product's sourcing stage, or its photo link. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const { id } = await ctx.params;
    const v = await body(req);
    if (!validId(id)) return json({ error: "invalid" }, 400);
    const patch: Record<string, unknown> = {};
    if (typeof v.stage === "string") {
      if (!STAGES.includes(v.stage)) return json({ error: "invalid" }, 400);
      patch.stage = v.stage; patch.updated = today();
    }
    if (typeof v.img === "string") {
      const img = v.img.trim();
      if (img && (img.length > 600 || !/^https:\/\/[^\s"'<>]+$/.test(img))) return json({ error: "invalid", message: "The photo link must start with https:// and contain no spaces." }, 400);
      patch.img = img;
    }
    if (!Object.keys(patch).length) return json({ error: "invalid" }, 400);
    const ok = await g.b.updateProduct(id, patch);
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
