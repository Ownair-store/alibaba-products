"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FLOW, HI, SHORT, STATUS, WEIGHTS, inquiryBody, isDemandUnique, isRejected, today } from "@/lib/constants";
import { store, supabase } from "@/lib/store";
import type { Inquiry, Meta, Product } from "@/lib/types";
import { InquiryForm, ProductReport, type InquiryDraft } from "./Drawer";
import Login from "./Login";
import ProductList from "./ProductList";
import { Count, ScoreRing } from "./ui";

type View = "active" | "rejected" | "inq" | "how";
type Filters = { st: string; stage: string; cat: string; reg: string; q: string; sort: string; layout: "table" | "cards" };
type DrawerState = { kind: "product"; id: string } | { kind: "inquiry"; draft: InquiryDraft } | null;

const NO_FILTERS = { st: "", stage: "", cat: "", reg: "", q: "" };
const TABS: [View, string][] = [["active", "Opportunities"], ["rejected", "Rejected"], ["inq", "Supplier inquiries"], ["how", "How it works"]];

function slug(name: string) {
  return (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "product") + "-" + Date.now().toString(36);
}

export default function Panel() {
  /* ---------- sign-in (Supabase only) ---------- */
  const [signedIn, setSignedIn] = useState<boolean | null>(supabase ? null : true);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => sub.subscription.unsubscribe();
  }, []);

  /* ---------- data ---------- */
  const [products, setProducts] = useState<Product[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [meta, setMeta] = useState<Meta>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const d = await store.load();
      setProducts(d.products);
      setInquiries(d.inquiries.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || ""))));
      setMeta(d.meta);
      setError("");
    } catch {
      setError("The product list could not be loaded. Check your connection and reload the page.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { if (signedIn) reload(); }, [signedIn, reload]);

  /* ---------- view state ---------- */
  const [view, setView] = useState<View>("active");
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, sort: "score", layout: "table" });
  const [animKey, setAnimKey] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [open, setOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [toastOn, setToastOn] = useState(false);
  const [requests, setRequests] = useState<{ id: string; name: string }[]>([]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  const toast = useCallback((m: string) => {
    setToastMsg(m); setToastOn(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastOn(false), 3800);
  }, []);

  /** Change filters and replay the list animation. */
  const filter = (patch: Partial<Filters>) => { setF((v) => ({ ...v, ...patch })); setAnimKey((k) => k + 1); };

  useEffect(() => {
    const mq = window.matchMedia("(max-width:760px)");
    const on = () => setNarrow(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  /* ---------- derived lists ---------- */
  const active = useMemo(() => products.filter((p) => !isRejected(p)), [products]);
  const rejected = useMemo(
    () => products.filter(isRejected).sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || ""))),
    [products],
  );
  const cats = useMemo(() => [...new Set(products.map((p) => p.cat).filter(Boolean))].sort(), [products]);
  const regs = useMemo(() => [...new Set(products.map((p) => p.region).filter(Boolean))].sort(), [products]);

  const shown = useMemo(() => {
    const q = f.q.toLowerCase();
    const sc = (p: Product) => (typeof p.score === "number" ? p.score : -1);
    const list = active.filter((p) => {
      if (f.st === "hi" && !((p.score ?? -1) >= HI)) return false;
      if (f.st === "req" && p.origin !== "request") return false;
      if (f.st === "du" && !isDemandUnique(p)) return false;
      if (f.st === "sup" && !(p.suppliers || []).length) return false;
      if (f.st && STATUS[f.st] && p.st !== f.st) return false;
      if (f.stage && p.stage !== f.stage) return false;
      if (f.cat && p.cat !== f.cat) return false;
      if (f.reg && p.region !== f.reg) return false;
      if (q) {
        const hay = [p.name, p.ref, p.use, p.cat, p.region, p.vendor, ...(p.suppliers || []).map((s) => s.name)].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort(
      f.sort === "new" ? (a, b) => String(b.added || "").localeCompare(String(a.added || "")) || sc(b) - sc(a)
      : f.sort === "stage" ? (a, b) => FLOW.indexOf(b.stage) - FLOW.indexOf(a.stage) || sc(b) - sc(a)
      : (a, b) => sc(b) - sc(a),
    );
    return list;
  }, [active, f]);

  const tiles: [string, number, string][] = [
    ["", active.length, "All opportunities"],
    ["req", active.filter((p) => p.origin === "request").length, "Your requests"],
    ["hi", active.filter((p) => (p.score ?? -1) >= HI).length, `Score ${HI} or more`],
    ["du", active.filter(isDemandUnique).length, "In demand and unique"],
    ["open", active.filter((p) => p.st === "open").length, STATUS.open.label],
    ["part", active.filter((p) => p.st === "part").length, STATUS.part.label],
    ["unk", active.filter((p) => p.st === "unk").length, STATUS.unk.label],
    ["sup", active.filter((p) => (p.suppliers || []).length > 0).length, "With Alibaba factories"],
  ];
  const anyFilter = !!(f.st || f.stage || f.cat || f.reg || f.q);

  /* ---------- tabs underline ---------- */
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [ink, setInk] = useState({ x: 0, w: 0 });
  const moveInk = useCallback(() => {
    const t = tabRefs.current[view];
    if (t) setInk({ x: t.offsetLeft, w: t.offsetWidth });
  }, [view]);
  useLayoutEffect(moveInk, [moveInk, active.length, rejected.length, inquiries.length, signedIn]);
  useEffect(() => {
    window.addEventListener("resize", moveInk);
    document.fonts?.ready.then(moveInk);
    return () => window.removeEventListener("resize", moveInk);
  }, [moveInk]);

  /* ---------- drawer ---------- */
  const openDrawer = (d: DrawerState) => {
    if (!open) lastFocus.current = document.activeElement as HTMLElement;
    setDrawer(d); setOpen(true);
  };
  const closeDrawer = useCallback(() => {
    setOpen(false);
    const el = lastFocus.current;
    if (el && document.contains(el)) el.focus();
    lastFocus.current = null;
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("lock", open);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && open) closeDrawer(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, closeDrawer]);

  const drawerProduct = drawer?.kind === "product" ? products.find((p) => p.id === drawer.id) : undefined;

  /* ---------- actions ---------- */
  const fail = () => toast("Couldn't save. Check your connection and try again.");

  const setStage = async (p: Product, stage: string) => {
    try { await store.updateProduct(p.id, { stage, updated: today() }); await reload(); toast(`Stage saved: ${stage}.`); } catch { fail(); }
  };

  const approve = async (p: Product, picks: number[]) => {
    if (!picks.length) { toast("Tick at least one factory first."); return; }
    try {
      for (const k of picks) {
        const x = (p.suppliers || [])[k];
        await store.saveInquiry(`${p.id}-${k}`, {
          pid: p.id, supplier: x.name || `Factory ${k + 1}`, url: x.url || "", body: inquiryBody(p),
          channel: "Alibaba message", status: "Approved", updated: today(),
        });
      }
      await reload();
      toast(`${picks.length} factor${picks.length === 1 ? "y" : "ies"} approved. See Supplier inquiries.`);
    } catch { fail(); }
  };

  const saveInquiry = async (d: InquiryDraft, status: string) => {
    const id = d.id || `${d.pid}-${Date.now().toString(36)}`;
    try {
      await store.saveInquiry(id, { pid: d.pid, supplier: d.supplier, url: d.url, body: d.body, channel: "Alibaba message", status, updated: today() });
      await reload(); closeDrawer(); setView("inq");
      toast(status === "Approved" ? "Inquiry approved." : "Draft saved.");
    } catch { fail(); }
  };

  const deleteInquiry = async (id: string) => {
    try { await store.deleteInquiry(id); await reload(); closeDrawer(); toast("Inquiry deleted."); } catch { toast("Couldn't delete. Try again."); }
  };

  const approveInquiry = async (m: Inquiry) => {
    const { id, ...rest } = m;
    try { await store.saveInquiry(id, { ...rest, status: "Approved", updated: today() }); await reload(); toast("Inquiry approved."); } catch { fail(); }
  };

  const [sname, setSname] = useState("");
  const [snotes, setSnotes] = useState("");
  const [sending, setSending] = useState(false);
  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = sname.trim();
    if (!name || sending) return;
    if (products.some((p) => p.origin === "request" && p.research === "running" && p.ref.toLowerCase() === name.toLowerCase())) {
      toast(`“${name}” is already waiting for the next scan.`); return;
    }
    setSending(true);
    const id = slug(name);
    try {
      await store.createProduct(id, {
        name, ref: name, vendor: "", cat: "Your requests", region: "Global", use: "", price: "",
        seen: "Requested in the panel", st: "unk", note: "", added: today(), updated: today(),
        stage: "Indian market research", score: null, origin: "request", research: "running",
        requirements: snotes.trim().slice(0, 400),
      });
      await reload();
      setRequests((r) => [{ id, name }, ...r]);
      setSname(""); setSnotes("");
      toast("Request saved. The next scan researches it.");
    } catch { fail(); } finally { setSending(false); }
  };

  /* ---------- render ---------- */
  if (signedIn === null) return <div className="wrap"><p className="empty">Loading…</p></div>;
  if (!signedIn) return <Login />;

  return (
    <div className="wrap">
      <header className="top">
        <div>
          <div className="eyebrow">Ownair · Seznik global sourcing</div>
          <h1>Alibaba Products</h1>
          <p>
            India first, USA second, Alibaba third. Every product is scored out of 100 and tracked from discovery to launch.{" "}
            {meta.lastRun ? `Last scan: ${meta.lastRun}. ${meta.summary || ""}` : "Scanned every morning."}
          </p>
        </div>
        <div className="topside">
          <span className="badge"><i className="dot" aria-hidden="true" />Daily scan on · factories contacted only after your approval</span>
          {supabase && <button className="btn ghost sm onhead" type="button" onClick={() => supabase?.auth.signOut()}>Sign out</button>}
        </div>
      </header>

      {store.mode === "local" && (
        <p className="banner">Sample data. Changes you make here are kept in this browser only, until the database is connected.</p>
      )}

      <section className="src" aria-labelledby="srch">
        <h2 id="srch">Source a product</h2>
        <ol className="flow">
          <li>Type the product</li><li>The next scan researches it</li><li>Alibaba factories are listed</li>
          <li>You tick which to contact</li><li>Messages go out after approval</li><li>Catalogues compared, best-fit model picked</li>
        </ol>
        <form onSubmit={submitRequest}>
          <input className="field" id="sname" type="text" value={sname} onChange={(e) => setSname(e.target.value)} placeholder="Product name, e.g. cordless garment steamer" aria-label="Product name" required />
          <input className="field" id="snotes" type="text" value={snotes} onChange={(e) => setSnotes(e.target.value)} placeholder="Must-haves, target price or quantity (optional)" aria-label="Requirements" />
          <button className="btn" type="submit" disabled={sending}>Request research</button>
        </form>
        {requests.length > 0 && (
          <div className="runs">
            {requests.map((r) => (
              <div className="run" key={r.id}>
                <span><b>{r.name}</b> · Saved. It will be researched in the next scan.</span>
                <span className="runbtns">
                  <button className="btn ghost sm" type="button" onClick={() => openDrawer({ kind: "product", id: r.id })}>Open</button>
                  <button className="btn ghost sm" type="button" onClick={() => setRequests((v) => v.filter((x) => x.id !== r.id))}>Clear</button>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <nav className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} className="tab" role="tab" type="button" aria-selected={view === k} ref={(el) => { tabRefs.current[k] = el; }}
            onClick={() => { setView(k); if (k === "active") setAnimKey((n) => n + 1); }}>
            {label}
            {k === "active" && <span>{active.length}</span>}
            {k === "rejected" && <span>{rejected.length}</span>}
            {k === "inq" && <span>{inquiries.length}</span>}
          </button>
        ))}
        <span className="ink" aria-hidden="true" style={{ transform: `translateX(${ink.x}px)`, width: ink.w }} />
      </nav>

      {view === "active" && (
        <section className="view stack">
          <div className="pipe" aria-label="Sourcing pipeline">
            {FLOW.map((s) => {
              const n = active.filter((p) => p.stage === s).length;
              return (
                <button key={s} className={"pstep" + (n ? "" : " zero")} type="button" title={s} aria-pressed={f.stage === s}
                  onClick={() => filter({ stage: f.stage === s ? "" : s })}>
                  <b>{loading ? 0 : <Count key={"p" + (loading ? 0 : 1)} n={n} />}</b><span>{SHORT[s]}</span>
                </button>
              );
            })}
          </div>

          <div className="tiles">
            {tiles.map(([k, n, label]) => (
              <button key={k || "all"} className="tile" type="button" aria-pressed={f.st === k}
                onClick={() => filter(k ? { st: k } : { ...NO_FILTERS })}>
                <b>{loading ? 0 : <Count n={n} />}</b><span>{label}</span>
              </button>
            ))}
          </div>

          <div className="bar">
            <input className="field" id="q" type="search" value={f.q} onChange={(e) => setF((v) => ({ ...v, q: e.target.value }))} placeholder="Search product, brand, supplier or use" aria-label="Search products" />
            <select className="field" id="cat" aria-label="Category" value={f.cat} onChange={(e) => filter({ cat: e.target.value })}>
              <option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select className="field" id="reg" aria-label="Region" value={f.reg} onChange={(e) => filter({ reg: e.target.value })}>
              <option value="">All regions</option>{regs.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select className="field" id="sort" aria-label="Sort" value={f.sort} onChange={(e) => filter({ sort: e.target.value })}>
              <option value="score">Sort: highest score</option><option value="new">Sort: newest</option><option value="stage">Sort: furthest stage</option>
            </select>
            <div className="seg" role="group" aria-label="Layout">
              <button type="button" aria-pressed={f.layout === "table"} onClick={() => filter({ layout: "table" })}>Table</button>
              <button type="button" aria-pressed={f.layout === "cards"} onClick={() => filter({ layout: "cards" })}>Cards</button>
            </div>
            {anyFilter && <button className="btn ghost sm" type="button" onClick={() => filter({ ...NO_FILTERS })}>Clear filters</button>}
            <span className="hint">{loading ? "Loading products…" : error ? "" : `${shown.length} of ${active.length} shown`}</span>
          </div>

          <ProductList products={shown} total={active.length} loading={loading} error={error} cards={narrow || f.layout === "cards"} animKey={animKey}
            onOpen={(id) => openDrawer({ kind: "product", id })} />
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
          <p>Saved here with your enquiry message. Nothing goes to a supplier from this site; approved inquiries are sent separately.</p>
          <div className="queue">
            {inquiries.length ? inquiries.map((m) => {
              const p = products.find((x) => x.id === m.pid);
              return (
                <div className="qitem" key={m.id}>
                  <div><b>{m.supplier || "Supplier"}</b> · {p ? p.name : m.pid}<br />
                    <small>{m.channel || "Alibaba message"} · {m.status || "Draft"}{m.updated ? " · " + m.updated : ""}</small></div>
                  <div className="qbtns">
                    <button className="btn ghost sm" type="button" onClick={() => openDrawer({ kind: "inquiry", draft: m })}>Open</button>
                    {m.status === "Draft" && <button className="btn sm" type="button" onClick={() => approveInquiry(m)}>Approve</button>}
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

      <div className={"scrim" + (open ? " on" : "")} role="dialog" aria-modal="true" aria-labelledby="dtitle" aria-hidden={!open}
        onClick={(e) => { if (e.target === e.currentTarget) closeDrawer(); }}>
        <div className="drawer">
          {drawer?.kind === "product" && drawerProduct && (
            <ProductReport p={drawerProduct} onClose={closeDrawer}
              onStage={(stage) => setStage(drawerProduct, stage)}
              onApprove={(picks) => approve(drawerProduct, picks)}
              onDraft={() => {
                const s0 = (drawerProduct.suppliers || [])[0] || {};
                setDrawer({ kind: "inquiry", draft: { pid: drawerProduct.id, supplier: s0.name || "", url: s0.url || "", body: inquiryBody(drawerProduct), status: "Draft" } });
              }} />
          )}
          {drawer?.kind === "inquiry" && (
            <InquiryForm key={drawer.draft.id || drawer.draft.pid} draft={drawer.draft}
              productName={products.find((p) => p.id === drawer.draft.pid)?.name || ""}
              onClose={closeDrawer} onSave={saveInquiry} onDelete={deleteInquiry} onToast={toast} />
          )}
        </div>
      </div>

      <div className={"toast" + (toastOn ? " on" : "")} role="status" aria-live="polite">{toastMsg}</div>
    </div>
  );
}
