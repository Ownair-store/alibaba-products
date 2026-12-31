import { body, fail, guard, json, str, today } from "@/lib/server/http";

/** Saves a typed research request. The next daily scan researches it. */
export async function POST(req: Request) {
  try {
    const g = await guard(req);
    if (!("b" in g)) return g;
    const v = await body(req);
    const name = str(v.name, 120);
    if (!name) return json({ error: "invalid", message: "Type a product name." }, 400);
    const id =
      (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "product") + "-" + Date.now().toString(36);
    const d = today();
    await g.b.createProduct(id, {
      name, ref: name, vendor: "", cat: "Your requests", region: "Global", use: "", price: "",
      seen: "Requested in the panel", st: "unk", note: "", added: d, updated: d,
      stage: "Indian market research", origin: "request", research: "running",
      requirements: str(v.requirements, 400), requestedBy: g.user.email,
    });
    return json({ ok: true, id });
  } catch (e) {
    return fail(e);
  }
}
