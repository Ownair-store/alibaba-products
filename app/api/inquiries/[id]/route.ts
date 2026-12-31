import { body, fail, guard, json, str, today, validId } from "@/lib/server/http";
import { EMAIL_RE } from "@/lib/server/mail";

type Ctx = { params: Promise<{ id: string }> };
const STATUSES = ["Draft", "Approved", "Sent"];

export async function PUT(req: Request, ctx: Ctx) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const { id } = await ctx.params;
    const v = await body(req);
    const pid = str(v.pid, 100);
    const status = str(v.status, 20);
    const url = str(v.url, 500);
    if (!validId(id) || !validId(pid) || !STATUSES.includes(status)) return json({ error: "invalid" }, 400);
    if (url && !/^https:\/\//.test(url)) return json({ error: "invalid", message: "The link must start with https://" }, 400);
    const email = str(v.email, 200);
    if (email && !EMAIL_RE.test(email)) return json({ error: "invalid", message: "That email address does not look right." }, 400);
    // Keep the record of an email that already went out.
    const old = ((await g.b.load()).inquiries.find((r) => r.id === id)?.data || {}) as Record<string, unknown>;
    const sent = old.sentAt ? { sentAt: old.sentAt, sentTo: old.sentTo, sentBy: old.sentBy } : {};
    await g.b.saveInquiry(id, {
      pid, supplier: str(v.supplier, 200), url, email, body: typeof v.body === "string" ? v.body.slice(0, 8000) : "",
      channel: old.sentAt ? "Email" : "Alibaba message", status, updated: today(), updatedBy: g.user.email, ...sent,
    });
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const { id } = await ctx.params;
    if (!validId(id)) return json({ error: "invalid" }, 400);
    await g.b.deleteInquiry(id);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
