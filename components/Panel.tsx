"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ApiError, api, type Session } from "@/lib/api";
import { FLOW, HI, SHORT, STATUS, WEIGHTS, inquiryBody, isDemandUnique, isRejected } from "@/lib/constants";
import type { Inquiry, Meta, Product } from "@/lib/types";
import Account from "./Account";
import { InquiryForm, ProductReport, type InquiryDraft } from "./Drawer";
import Login from "./Login";
import ProductList from "./ProductList";
import { Count, ScoreRing } from "./ui";

type View = "active" | "mine" | "rejected" | "inq" | "how";
type Filters = { st: string; stage: string; cat: string; reg: string; q: string; sort: string };
type DrawerState = { kind: "product"; id: string } | { kind: "inquiry"; draft: InquiryDraft } | { kind: "account" } | null;
/** loading: first request in flight. out: signed out. nodb: production without a database. */
type Gate = "loading" | "in" | "out" | "nodb";

const NO_FILTERS = { st: "", stage: "", cat: "", reg: "", q: "" };
const TABS: [View, string][] = [["active", "Daily finds"], ["mine", "My searches"], ["rejected", "Rejected"], ["inq", "Supplier inquiries"], ["how", "How it works"]];
const isMine = (p: Product) => p.origin === "request";

export default function Panel() {
  /* ---------- data ---------- */
  const [gate, setGate] = useState<Gate>("loading");
  const [mode, setMode] = useState<"database" | "sample">("database");
  const [user, setUser] = useState<Session | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [meta, setMeta] = useState<Meta>({});
  const [mailOn, setMailOn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const d = await api.load();
      setMode(d.mode);
      setMailOn(d.mail);
      setUser(d.user);
      setProducts(d.products);
      setInquiries(d.inquiries.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || ""))));
      setMeta(d.meta);
      setError("");
      setGate("in");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setGate("out");
      else if (e instanceof ApiError && e.status === 503) setGate("nodb");
      else { setError("The product list could not be loaded. Check your connection and reload the page."); setGate((g) => (g === "loading" ? "in" : g)); }
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  // Pick up the daily scan's new products when someone comes back to the tab.
  useEffect(() => {
    const onFocus = () => { if (gate === "in" && document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [gate, reload]);

  /* ---------- view state ---------- */
  const [view, setView] = useState<View>("active");
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, sort: "score" });
  const [animKey, setAnimKey] = useState(0);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [open, setOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [toastOn, setToastOn] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  const toast = useCallback((m: string) => {
    setToastMsg(m); setToastOn(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastOn(false), 3800);
  }, []);

  /** Change filters and replay the list animation. */
  const filter = (patch: Partial<Filters>) => { setF((v) => ({ ...v, ...patch })); setAnimKey((k) => k + 1); };

  /* ---------- derived lists ---------- */
  // Opportunities are what the daily scan found. Typed searches are kept apart in "My searches".
  const active = useMemo(() => products.filter((p) => !isRejected(p) && !isMine(p)), [products]);
  const mine = useMemo(
    () => products.filter(isMine).sort((a, b) => String(b.added || "").localeCompare(String(a.added || "")) || b.id.localeCompare(a.id)),
    [products],
  );
  const rejected = useMemo(
    () => products.filter((p) => isRejected(p) && !isMine(p)).sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || ""))),
    [products],
  );
  const cats = useMemo(() => [...new Set(active.map((p) => p.cat).filter(Boolean))].sort(), [active]);
  const regs = useMemo(() => [...new Set(active.map((p) => p.region).filter(Boolean))].sort(), [active]);

  /** Does a product pass the current filters? "skip" leaves one filter out, for the sidebar counts. */
  const passes = useCallback((p: Product, skip?: "cat" | "st", stKey: string = f.st) => {
    const q = f.q.toLowerCase();
    const st = skip === "st" ? stKey : f.st;
    if (st === "hi" && !((p.score ?? -1) >= HI)) return false;
    if (st === "du" && !isDemandUnique(p)) return false;
    if (st === "sup" && !(p.suppliers || []).length) return false;
    if (st && STATUS[st] && p.st !== st) return false;
    if (f.stage && p.stage !== f.stage) return false;
    if (skip !== "cat" && f.cat && p.cat !== f.cat) return false;
    if (f.reg && p.region !== f.reg) return false;
    if (q) {
      // Every word typed must appear somewhere, in any order: "food processor" finds "food waste processor".
      const hay = [p.name, p.ref, p.use, p.cat, p.region, p.vendor, ...(p.suppliers || []).map((s) => s.name)].join(" ").toLowerCase();
      if (!q.split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
    }
    return true;
  }, [f]);

  const shown = useMemo(() => {
    const sc = (p: Product) => (typeof p.score === "number" ? p.score : -1);
    const list = active.filter((p) => passes(p));
    list.sort(
      f.sort === "new" ? (a, b) => String(b.added || "").localeCompare(String(a.added || "")) || sc(b) - sc(a)
      : f.sort === "stage" ? (a, b) => FLOW.indexOf(b.stage) - FLOW.indexOf(a.stage) || sc(b) - sc(a)
      : (a, b) => sc(b) - sc(a),
    );
    return list;
  }, [active, f, passes]);

  // Sidebar counts follow the other filters, so each number is what a click would show.
  const inCat = active.filter((p) => passes(p, "cat"));
  const stCount = (k: string) => active.filter((p) => passes(p, "st", k)).length;
  const tiles: [string, number, string][] = [
    ["", stCount(""), "All daily finds"],
    ["hi", stCount("hi"), `Score ${HI} or more`],
    ["du", stCount("du"), "In demand and unique"],
    ["open", stCount("open"), STATUS.open.label],
    ["part", stCount("part"), STATUS.part.label],
    ["unk", stCount("unk"), STATUS.unk.label],
    ["sup", stCount("sup"), "With Alibaba factories"],
  ];
  const anyFilter = !!(f.st || f.stage || f.cat || f.reg || f.q);
  const stats: [number, string][] = [
    [products.length, "products tracked"],
    [active.filter((p) => p.st === "open").length, "not found in India"],
    [products.filter((p) => !isRejected(p) && (p.suppliers || []).length > 0).length, "with Alibaba factories"],
    [products.filter(isRejected).length, "rejected"],
  ];

  /* ---------- tabs underline ---------- */
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [ink, setInk] = useState({ x: 0, w: 0 });
  const moveInk = useCallback(() => {
    const t = tabRefs.current[view];
    if (t) setInk({ x: t.offsetLeft, w: t.offsetWidth });
  }, [view]);
  useLayoutEffect(moveInk, [moveInk, active.length, mine.length, rejected.length, inquiries.length, gate]);
  useEffect(() => {
    window.addEventListener("resize", moveInk);
    document.fonts?.ready.then(moveInk);
    return () => window.removeEventListener("resize", moveInk);
  }, [moveInk]);

  /* ---------- drawer ---------- */
  const mustChange = !!user?.mustChange;
  const openDrawer = (d: DrawerState) => {
    if (!open) lastFocus.current = document.activeElement as HTMLElement;
    setDrawer(d); setOpen(true);
  };
  const closeDrawer = useCallback(() => {
    if (mustChange) return; // the temporary password has to be replaced first
    setOpen(false);
    const el = lastFocus.current;
    if (el && document.contains(el)) el.focus();
    lastFocus.current = null;
  }, [mustChange]);
  useEffect(() => {
    document.documentElement.classList.toggle("lock", open);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && open) closeDrawer(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, closeDrawer]);
  useEffect(() => { if (gate === "in" && mustChange) { setDrawer({ kind: "account" }); setOpen(true); } }, [gate, mustChange]);

  const drawerProduct = drawer?.kind === "product" ? products.find((p) => p.id === drawer.id) : undefined;

  /* ---------- actions ---------- */
  /** Runs a change, then reloads. A 401 sends the person back to the sign-in screen. */
  const run = async (work: () => Promise<unknown>, done: string, failed = "Couldn't save. Check your connection and try again.") => {
    try {
      await work();
      await reload();
      if (done) toast(done);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setGate("out");
      else toast(e instanceof ApiError && e.message && e.message !== e.code ? e.message : failed);
      return false;
    }
  };

  /** A factory's saved email, if it looks like one address. */
  const supEmail = (e?: string) => (e && /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(e.trim()) ? e.trim() : "");

  const approve = async (p: Product, picks: number[]) => {
    if (!picks.length) { toast("Tick at least one factory first."); return; }
    await run(async () => {
      for (const k of picks) {
        const x = (p.suppliers || [])[k];
        await api.saveInquiry(`${p.id}-${k}`, { pid: p.id, supplier: x.name || `Factory ${k + 1}`, url: /^https:\/\//.test(x.url || "") ? (x.url as string) : "", email: supEmail(x.email), body: inquiryBody(p, x), status: "Approved" });
      }
    }, `${picks.length} factor${picks.length === 1 ? "y" : "ies"} approved. See Supplier inquiries.`);
  };

  const saveInquiry = async (d: InquiryDraft, status: string) => {
    const id = d.id || `${d.pid}-${Date.now().toString(36)}`;
    const ok = await run(() => api.saveInquiry(id, { pid: d.pid, supplier: d.supplier, url: d.url, email: d.email || "", body: d.body, status }), status === "Approved" ? "Inquiry approved." : "Draft saved.");
    if (ok) { setOpen(false); setView("inq"); }
  };

  const setInquiryStatus = (m: Inquiry, status: string, done: string) =>
    run(() => api.saveInquiry(m.id, { pid: m.pid, supplier: m.supplier, url: m.url, email: m.email || "", body: m.body, status }), done);

  // Sending asks for a second click within six seconds, and shows the address it will go to.
  const [sendArmed, setSendArmed] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  useEffect(() => {
    if (!sendArmed) return;
    const t = setTimeout(() => setSendArmed(null), 6000);
    return () => clearTimeout(t);
  }, [sendArmed]);
  const sendEmail = async (m: Inquiry) => {
    if (sendingId) return;
    if (sendArmed !== m.id) { setSendArmed(m.id); return; }
    setSendArmed(null); setSendingId(m.id);
    await run(() => api.sendInquiry(m.id), `Email sent to ${m.email}.`, "The email could not be sent. Nothing was marked as sent.");
    setSendingId(null);
  };

  const deleteSearch = async (id: string) => {
    const ok = await run(() => api.deleteSearch(id), "Search deleted.", "Couldn't delete. Try again.");
    if (ok && drawer?.kind === "product" && drawer.id === id) setOpen(false);
  };

  const [sname, setSname] = useState("");
  const [snotes, setSnotes] = useState("");
  const [sending, setSending] = useState(false);
  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = sname.trim();
    if (!name || sending) return;
    if (mine.some((p) => p.research === "running" && p.ref.toLowerCase() === name.toLowerCase())) {
      toast(`“${name}” is already waiting for the next scan.`); return;
    }
    setSending(true);
    const ok = await run(() => api.requestResearch(name, snotes.trim()), "Request saved. The next scan researches it.");
    if (ok) { setSname(""); setSnotes(""); setView("mine"); setAnimKey((k) => k + 1); }
    setSending(false);
  };

  const signOut = async () => {
    try { await api.logout(); } catch { /* the cookie is cleared either way on the next load */ }
    setProducts([]); setInquiries([]); setUser(null); setOpen(false); setGate("out");
  };

  /* ---------- render ---------- */
  if (gate === "loading") return <div className="wrap"><p className="empty">Loading…</p></div>;
  if (gate === "out") return <Login onDone={() => { setLoading(true); setGate("loading"); reload(); }} />;
  if (gate === "nodb")
    return (
      <div className="wrap login">
        <div className="card">
          <div className="eyebrow">Ownair · Seznik global sourcing</div>
          <h1>Alibaba Aur 40 Products</h1>
          <p>The database is not connected to this site yet. In Vercel, open Storage, connect the database to this project, then redeploy.</p>
        </div>
      </div>
    );

  return (
    <div className="shell">
      <div className="util">
        <div className="util-in">
          <span>Oratech Lifestyle · product sourcing desk</span>
          <span>{meta.lastRun ? `Last scan ${meta.lastRun}${meta.summary ? " · " + meta.summary : ""}` : "Scanned every morning"}</span>
        </div>
      </div>

      <header className="hdr">
        <div className="hdr-in">
          <div className="brand">
            <span className="mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8l9-5 9 5v8l-9 5-9-5z" /><path d="M3 8l9 5 9-5" /><path d="M12 13v8" /></svg>
            </span>
            <span className="bname">Alibaba Aur 40 Products</span>
          </div>
          <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); setView("active"); setAnimKey((k) => k + 1); }}>
            <input id="q" type="search" value={f.q} placeholder="Search product, brand, supplier or use" aria-label="Search products"
              onChange={(e) => { setF((v) => ({ ...v, q: e.target.value })); if (view !== "active") setView("active"); }} />
            <button type="submit">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              Search
            </button>
          </form>
          {mode === "database" && user && (
            <div className="who">
              <span>{user.email}</span>
              <button className="btn ghost sm" type="button" onClick={() => openDrawer({ kind: "account" })}>Password</button>
              <button className="btn ghost sm" type="button" onClick={signOut}>Sign out</button>
            </div>
          )}
        </div>
        <nav className="tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} className="tab" role="tab" type="button" aria-selected={view === k} ref={(el) => { tabRefs.current[k] = el; }}
              onClick={() => { setView(k); setAnimKey((n) => n + 1); }}>
              {label}
              {k === "active" && <span>{active.length}</span>}
              {k === "mine" && <span>{mine.length}</span>}
              {k === "rejected" && <span>{rejected.length}</span>}
              {k === "inq" && <span>{inquiries.length}</span>}
            </button>
          ))}
          <span className="ink" aria-hidden="true" style={{ transform: `translateX(${ink.x}px)`, width: ink.w }} />
        </nav>
      </header>

      <section className="hero">
        <div className="hero-in">
          <div className="hero-text">
            <h1>New products from around the world, checked against India</h1>
            <p>Every morning the scan adds new finds, checks whether they already sell in India and lists Alibaba factories for the strongest ones. Factories are contacted only after your approval.</p>
            <div className="stats">
              {stats.map(([n, label]) => (
                <div key={label}><b>{loading ? 0 : <Count n={n} />}</b><span>{label}</span></div>
              ))}
            </div>
          </div>
          <form className="reqbox" onSubmit={submitRequest} aria-labelledby="srch">
            <h2 id="srch">Source a product</h2>
            <p>Type a product and its must-haves. The next morning scan researches it and lists factories.</p>
            <label htmlFor="sname">Product name</label>
            <input className="field" id="sname" type="text" maxLength={120} value={sname} onChange={(e) => setSname(e.target.value)} placeholder="For example: cordless garment steamer" required />
            <label htmlFor="snotes">Must-haves, target price or quantity (optional)</label>
            <input className="field" id="snotes" type="text" maxLength={400} value={snotes} onChange={(e) => setSnotes(e.target.value)} placeholder="For example: 6 litre, glass window" />
            <button className="btn" type="submit" disabled={sending}>Request research</button>
          </form>
        </div>
      </section>

      <main className="main">
        {mode === "sample" && (
          <p className="banner">Local sample data. No database is connected, so changes are lost when the server restarts.</p>
        )}

        {view === "active" && (
          <aside className="side" aria-label="Filters">
            <div className="sgroup">
              <h2>Categories</h2>
              <button className="sbtn" type="button" aria-pressed={!f.cat} onClick={() => filter({ cat: "" })}><span>All categories</span><span>{inCat.length}</span></button>
              {cats.map((c) => (
                <button className="sbtn" type="button" key={c} aria-pressed={f.cat === c} onClick={() => filter({ cat: f.cat === c ? "" : c })}>
                  <span>{c}</span><span>{inCat.filter((p) => p.cat === c).length}</span>
                </button>
              ))}
            </div>
            <div className="sgroup">
              <h2>Shortlists</h2>
              {tiles.map(([k, n, label]) => (
                <button className="sbtn" type="button" key={k || "all"} aria-pressed={f.st === k} onClick={() => filter({ st: k })}>
                  <span>{label}</span><span>{n}</span>
                </button>
              ))}
            </div>
          </aside>
        )}

        <div className="content">
      {view === "active" && (
        <section className="view stack">
          <div className="bar">
            <h2 className="listhead">Daily finds</h2>
            <select className="field" id="stage" aria-label="Sourcing stage" value={f.stage} onChange={(e) => filter({ stage: e.target.value })}>
              <option value="">All stages</option>
              {FLOW.map((s) => <option key={s} value={s}>{SHORT[s] || s} ({active.filter((p) => p.stage === s).length})</option>)}
            </select>
            <select className="field" id="reg" aria-label="Region" value={f.reg} onChange={(e) => filter({ reg: e.target.value })}>
              <option value="">All regions</option>{regs.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select className="field" id="sort" aria-label="Sort" value={f.sort} onChange={(e) => filter({ sort: e.target.value })}>
              <option value="score">Sort: highest score</option><option value="new">Sort: newest</option><option value="stage">Sort: furthest stage</option>
            </select>
            {anyFilter && <button className="btn ghost sm" type="button" onClick={() => filter({ ...NO_FILTERS })}>Clear filters</button>}
            <span className="hint">{loading ? "Loading products…" : error ? "" : `${shown.length} of ${active.length} shown`}</span>
          </div>

          <ProductList products={shown} loading={loading} error={error} animKey={animKey}
            emptyText="No products match. Clear the filters or try another search."
            onOpen={(id) => openDrawer({ kind: "product", id })} />
          {!loading && !error && f.q.trim() && (
            <p className="note searchnote">
              Search looks only through the products already saved here; it does not search Alibaba or the web.{" "}
              {shown.length === 0 && "To have a new product researched, send it to the next morning scan: "}
              {shown.length === 0 && (
                <button className="btn ghost sm" type="button" onClick={() => { setSname(f.q.trim().slice(0, 120)); document.getElementById("sname")?.focus(); document.getElementById("srch")?.scrollIntoView({ block: "center" }); }}>
                  Put “{f.q.trim().slice(0, 40)}” in Source a product
                </button>
              )}
            </p>
          )}
        </section>
      )}

      {view === "mine" && (
        <section className="view stack">
          <h2 className="listhead">My searches</h2>
          <p className="note" style={{ margin: 0 }}>Products you typed into Source a product. They are kept apart from the daily scan&apos;s list, and you can delete any of them.</p>
          <ProductList products={mine} loading={loading} error={error} animKey={animKey}
            emptyText="Nothing here yet. Type a product into Source a product and it appears in this list."
            onOpen={(id) => openDrawer({ kind: "product", id })} onDelete={deleteSearch} />
        </section>
      )}

      {view === "rejected" && (
        <section className="view card">
          <h2>Rejected products</h2>
          <p>Kept on file with the reason, so the daily scan never suggests them again.</p>
          <div className="rej">
            {rejected.length ? rejected.map((p) => (
              <div className="rejitem" key={p.id} tabIndex={0} onClick={() => openDrawer({ kind: "product", id: p.id })}
                onKeyDown={(e) => { if (e.key === "Enter") openDrawer({ kind: "product", id: p.id }); }}>
                <div>
                  <div className="pname">{p.name}</div>
                  <div className="pref">{p.ref} · {p.region}</div>
                  <p><b>Why rejected:</b> {p.rejectReason || "No reason recorded."}</p>
                </div>
                <ScoreRing p={p} />
              </div>
            )) : <div className="empty">Nothing rejected yet.</div>}
          </div>
        </section>
      )}

      {view === "inq" && (
        <section className="view card">
          <h2>Supplier inquiries</h2>
          <p>Saved here with your enquiry message. An approved inquiry that has an email address can be sent from here with Send email; each one is sent once, and only when you click. Alibaba suppliers without an email are messaged through your Alibaba account, then marked as sent.</p>
          {!mailOn && <p className="banner">Email sending is not set up yet, so the Send email button is hidden. Add the mailbox settings in Vercel to turn it on.</p>}
          <div className="queue">
            {inquiries.length ? inquiries.map((m) => {
              const p = products.find((x) => x.id === m.pid);
              return (
                <div className="qitem" key={m.id}>
                  <div><b>{m.supplier || "Supplier"}</b> · {p ? p.name : m.pid}<br />
                    <small>
                      {m.sentAt ? `Sent by email to ${m.sentTo || m.email} on ${m.sentAt}` : `${m.channel || "Alibaba message"} · ${m.status || "Draft"}${m.updated ? " · " + m.updated : ""}`}
                      {!m.sentAt && m.email ? ` · ${m.email}` : ""}
                    </small></div>
                  <div className="qbtns">
                    <button className="btn ghost sm" type="button" onClick={() => openDrawer({ kind: "inquiry", draft: m })}>Open</button>
                    {m.status === "Draft" && <button className="btn sm" type="button" onClick={() => setInquiryStatus(m, "Approved", "Inquiry approved.")}>Approve</button>}
                    {m.status === "Approved" && m.email && mailOn && (
                      <button className="btn sm" type="button" disabled={sendingId === m.id} onClick={() => sendEmail(m)}>
                        {sendingId === m.id ? "Sending…" : sendArmed === m.id ? `Click again to send to ${m.email}` : "Send email"}
                      </button>
                    )}
                    {m.status === "Approved" && <button className="btn ghost sm" type="button" onClick={() => setInquiryStatus(m, "Sent", "Marked as sent.")}>Mark as sent</button>}
                  </div>
                </div>
              );
            }) : <div className="empty">No inquiries yet. Open a product, tick the factories to contact and approve them.</div>}
          </div>
        </section>
      )}

      {view === "how" && (
        <section className="view card">
          <h2>How the daily scan works</h2>
          <p>Runs every morning and follows the master prompt&apos;s order.</p>
          <ol className="steps">
            <li><b>India first</b><span>Amazon.in best sellers, movers and new releases, Flipkart, Blinkit and Zepto, Indian D2C brands, Google Trends and review complaints.</span></li>
            <li><b>USA second</b><span>Amazon US, Kickstarter, Indiegogo, Product Hunt, Walmart, Best Buy and CES, plus China, Japan, Korea and Europe for new technology.</span></li>
            <li><b>Validate and score</b><span>Checks availability and competitors in India, then scores each product out of 100. Products below 50 or already crowded go to Rejected with a reason.</span></li>
            <li><b>Alibaba third</b><span>Finds listings and price tiers for products scoring {HI} or more, and marks whether each supplier is shown as a manufacturer or a trading company.</span></li>
            <li><b>You approve factories</b><span>Open a product, tick the factories to contact and approve them. Messages go out only after your approval.</span></li>
          </ol>
          <div className="weights">
            {WEIGHTS.map(([k, label, max]) => <div key={k}><span>{label}</span><b>{max}</b></div>)}
            <div><span>Total</span><b>100</b></div>
          </div>
        </section>
      )}

        </div>
      </main>

      <div className={"scrim" + (open ? " on" : "")} role="dialog" aria-modal="true" aria-labelledby="dtitle" aria-hidden={!open}
        onClick={(e) => { if (e.target === e.currentTarget) closeDrawer(); }}>
        <div className="drawer">
          {drawer?.kind === "product" && drawerProduct && (
            <ProductReport p={drawerProduct} onClose={closeDrawer}
              onStage={(stage) => { run(() => api.setStage(drawerProduct.id, stage), `Stage saved: ${stage}.`); }}
              onApprove={(picks) => approve(drawerProduct, picks)}
              onImage={(img) => { run(() => api.setImage(drawerProduct.id, img), img ? "Photo saved." : "Photo removed."); }}
              onDelete={isMine(drawerProduct) ? () => deleteSearch(drawerProduct.id) : undefined}
              onDraft={() => {
                const s0 = (drawerProduct.suppliers || [])[0] || {};
                setDrawer({ kind: "inquiry", draft: { pid: drawerProduct.id, supplier: s0.name || "", url: /^https:\/\//.test(s0.url || "") ? (s0.url as string) : "", email: supEmail(s0.email), body: inquiryBody(drawerProduct, s0), status: "Draft" } });
              }} />
          )}
          {drawer?.kind === "inquiry" && (
            <InquiryForm key={drawer.draft.id || drawer.draft.pid} draft={drawer.draft} mailOn={mailOn}
              onSend={async (d) => {
                const id = d.id || `${d.pid}-${Date.now().toString(36)}`;
                const ok = await run(async () => {
                  await api.saveInquiry(id, { pid: d.pid, supplier: d.supplier, url: d.url, email: d.email || "", body: d.body, status: "Approved" });
                  await api.sendInquiry(id);
                }, `Email sent to ${d.email}.`, "The email could not be sent. The inquiry is saved as approved, and nothing was marked as sent.");
                if (ok) { setOpen(false); setView("inq"); }
              }}
              productName={products.find((p) => p.id === drawer.draft.pid)?.name || ""}
              onClose={closeDrawer} onSave={saveInquiry}
              onDelete={async (id) => { const ok = await run(() => api.deleteInquiry(id), "Inquiry deleted.", "Couldn't delete. Try again."); if (ok) setOpen(false); }}
              onToast={toast} />
          )}
          {drawer?.kind === "account" && user && (
            <Account email={user.email} mustChange={mustChange} onClose={closeDrawer}
              onChanged={async () => { await reload(); setOpen(false); toast("Password changed."); }} />
          )}
        </div>
      </div>

      <div className={"toast" + (toastOn ? " on" : "")} role="status" aria-live="polite">{toastMsg}</div>
    </div>
  );
}
