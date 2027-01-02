import { fail, guard, json, today, validId } from "@/lib/server/http";
import { EMAIL_RE, mailReady, sendMail } from "@/lib/server/mail";
import { inquirySubject } from "@/lib/constants";

type Ctx = { params: Promise<{ id: string }> };
/** Most emails the site sends in one India day, across everyone. */
const DAILY_LIMIT = 30;

/** Sends one approved inquiry by email, once, and records it as sent. */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const { id } = await ctx.params;
    if (!validId(id)) return json({ error: "invalid" }, 400);
    if (!mailReady()) return json({ error: "mail_not_configured", message: "Email sending is not set up on this site yet." }, 503);

    const d = await g.b.load();
    const row = d.inquiries.find((r) => r.id === id);
    if (!row) return json({ error: "not_found", message: "This inquiry no longer exists." }, 404);
    const q = row.data as Record<string, unknown>;
    const email = typeof q.email === "string" ? q.email.trim() : "";
    const text = typeof q.body === "string" ? q.body.trim() : "";
    if (q.status !== "Approved") return json({ error: "not_approved", message: "Only an approved inquiry can be sent. A sent one is not sent again." }, 409);
    if (!EMAIL_RE.test(email)) return json({ error: "no_email", message: "Add the supplier's email address first." }, 400);
    if (!text) return json({ error: "empty", message: "The message is empty." }, 400);

    const day = today();
    const sentToday = d.inquiries.filter((r) => String((r.data as Record<string, unknown>).sentAt || "").startsWith(day)).length;
    if (sentToday >= DAILY_LIMIT) return json({ error: "limit", message: `The limit of ${DAILY_LIMIT} emails a day is reached. Try again tomorrow.` }, 429);

    const product = d.products.find((p) => p.id === q.pid);
    const name = String((product?.data as Record<string, unknown> | undefined)?.name || "product");
    try {
      await sendMail(email, inquirySubject({ name }), text);
    } catch (e) {
      console.error(e);
      return json({ error: "send_failed", message: "The email could not be sent. Check the mailbox settings, then try again. Nothing was marked as sent." }, 502);
    }
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
    await g.b.saveInquiry(id, { ...q, status: "Sent", channel: "Email", updated: day, sentAt: `${day} ${time}`, sentTo: email, sentBy: g.user.email });
    return json({ ok: true, to: email });
  } catch (e) {
    return fail(e);
  }
}
