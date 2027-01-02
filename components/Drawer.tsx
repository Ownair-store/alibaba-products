"use client";
import { useEffect, useRef, useState } from "react";
import { FLOW, HI, STAGES, STATUS, WEIGHTS, isRejected, safeUrl } from "@/lib/constants";
import type { Inquiry, Product } from "@/lib/types";
import { ExtLink, KV, ProductPhoto, ScoreRing, StageSegs } from "./ui";

/* ---------- product report ---------- */

type ReportProps = {
  p: Product;
  onClose: () => void;
  onStage: (stage: string) => void;
  onApprove: (indexes: number[]) => Promise<void>;
  onDraft: () => void;
  /** Saves the photo link ("" removes it). */
  onImage: (img: string) => void;
  /** Only passed for your own typed searches. */
  onDelete?: () => void;
};

export function ProductReport({ p, onClose, onStage, onApprove, onDraft, onImage, onDelete }: ReportProps) {
  const [img, setImg] = useState(p.img || "");
  useEffect(() => { setImg(p.img || ""); }, [p.id, p.img]);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const s = STATUS[p.st] || STATUS.unk;
  const i = p.india || {}, u = p.usa || {}, n = p.innovation || {}, r = p.rec || {}, parts = p.scoreParts || {};
  const sups = p.suppliers || [];
  const canPick = sups.length > 0 && STAGES.indexOf(p.stage) < 4;
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const si = FLOW.indexOf(p.stage);

  useEffect(() => { setPicked([]); setArmed(false); closeRef.current?.focus(); }, [p.id]);

  const toggle = (k: number) => setPicked((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]));
  const allTicked = picked.length === sups.length && sups.length > 0;
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start" });
  const sources = (p.src || []).filter((x) => x && safeUrl(x.u));

  return (
    <>
      <div className="dhead">
        <div className="dtitle">
          <div>
            <div className="eyebrow">Product opportunity · {p.region} · {p.cat}</div>
            <h2 id="dtitle">{p.name}</h2>
            <div className="pref">{p.ref}{p.vendor ? " · " + p.vendor : ""}</div>
          </div>
          <div className="dside">
            <ScoreRing p={p} />
            <button className="btn ghost" type="button" ref={closeRef} onClick={onClose}>Close</button>
          </div>
        </div>
        <div className="dnav">
          <button type="button" onClick={() => go("sec-1")}>Overview</button>
          <button type="button" onClick={() => go("sec-2")}>India</button>
          <button type="button" onClick={() => go("sec-3")}>USA and world</button>
          <button type="button" onClick={() => go("sec-4")}>Alibaba{sups.length ? ` (${sups.length})` : ""}</button>
          <button type="button" onClick={() => go("sec-5")}>Innovation</button>
          <button type="button" onClick={() => go("sec-6")}>Recommendation</button>
        </div>
      </div>

      <div className="dbody" key={p.id}>
        <div className="stagebox">
          {isRejected(p) ? <b>Rejected</b> : (
            <>
              <div className="stg"><b>{p.stage} · step {si + 1} of {FLOW.length}</b></div>
              <StageSegs stage={p.stage} big />
            </>
          )}
          <div className="dact">
            <label htmlFor="stagesel" className="note">Move to</label>
            <select className="field" id="stagesel" style={{ padding: "6px 10px" }} value={p.stage || "Discovered"} onChange={(e) => onStage(e.target.value)}>
              {STAGES.map((x) => <option key={x}>{x}</option>)}
            </select>
            <button className="btn ghost sm" type="button" onClick={onDraft}>Draft supplier inquiry</button>
            {onDelete && (
              <button className="btn ghost sm" type="button" onClick={() => (armed ? onDelete() : setArmed(true))}>
                {armed ? "Click again to delete" : "Delete this search"}
              </button>
            )}
          </div>
        </div>

        {isRejected(p) && <div className="sec"><h3>Why rejected</h3><p style={{ margin: 0 }}>{p.rejectReason || "No reason recorded."}</p></div>}
        {p.requirements && <div className="sec"><h3>Your requirements</h3><p style={{ margin: 0 }}>{p.requirements}</p></div>}

        <div className="sec" id="sec-1"><h3><em>1</em>Product overview</h3>
          <ProductPhoto src={p.img} alt={p.name} className="dphoto" />
          <KV pairs={[["What it is", p.use], ["Problem it solves", p.problem], ["What makes it unique", p.unique], ["Global price", p.price], ["Where seen", p.seen]]} />
        </div>

        <form className="photoform" onSubmit={(e) => { e.preventDefault(); onImage(img.trim()); }}>
          <label htmlFor="pimg" className="note">Photo link</label>
          <input className="field" id="pimg" type="url" value={img} onChange={(e) => setImg(e.target.value)} placeholder="https://… link to a product picture" />
          <button className="btn ghost sm" type="submit" disabled={img.trim() === (p.img || "")}>Save photo</button>
        </form>

        <div className="sec" id="sec-2"><h3><em>2</em>Indian market</h3>
          <p style={{ margin: "0 0 10px" }}><span className={"pill " + s.cls}>{s.label}</span></p>
          <KV pairs={[["Availability", p.note], ["Competitors", i.competitors], ["Current pricing", i.pricing], ["Demand indicators", i.demand], ["Market gap", i.gap]]} />
        </div>

        <div className="sec" id="sec-3"><h3><em>3</em>USA and global market</h3>
          <KV pairs={[["Brands", u.brands], ["Pricing", u.pricing], ["Consumer demand", u.demand], ["Technology trends", u.trends]]} />
        </div>

        <div className="sec" id="sec-4"><h3><em>4</em>Alibaba sourcing</h3>
          {sups.length === 0 ? (
            <p className="note">No suppliers yet. The daily scan looks for factories for typed requests and for products scoring {HI} or more.</p>
          ) : (
            <>
              <div className="sups">
                {sups.map((x, k) => {
                  const t = /manuf/i.test(x.type || "") ? "t-mfr" : /trad/i.test(x.type || "") ? "t-trd" : "t-unv";
                  const rows: [string, string | undefined][] = [["Location", x.location], ["Years", x.years], ["Verified", x.verified], ["MOQ", x.moq], ["Price", x.price], ["OEM/ODM", x.oem], ["Certificates", x.certs], ["Lead time", x.lead], ["Email", x.email]];
                  const shown = rows.filter((row) => row[1]);
                  return (
                    <div className="sup" key={k}>
                      <div className="suphead">
                        <div><ExtLink text={x.name && x.name !== "Not shown" ? x.name : `Alibaba listing ${k + 1}`} href={x.url} /></div>
                        <span className={"tag " + t}>{x.type || "Not verified"}</span>
                      </div>
                      {shown.length > 0 && <dl>{shown.map(([a, b]) => <div key={a} style={{ display: "contents" }}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
                      {x.notes && <div className="note">{x.notes}</div>}
                      {canPick && (
                        <label htmlFor={`pick-${k}`}>
                          <input type="checkbox" className="pick" id={`pick-${k}`} checked={picked.includes(k)} onChange={() => toggle(k)} />
                          Contact this factory
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
              {canPick && (
                <div className="dact" style={{ marginTop: 12 }}>
                  <button className="btn" type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onApprove(picked); } finally { setBusy(false); } }}>Approve ticked factories</button>
                  <button className="btn ghost" type="button" onClick={() => setPicked(allTicked ? [] : sups.map((_, k) => k))}>{allTicked ? "Untick all" : "Tick all"}</button>
                  <span className="note">Approved factories are saved under Supplier inquiries with your enquiry message and, where the scan found one, the factory&apos;s email. Nothing is sent until you click Send email there.</span>
                </div>
              )}
            </>
          )}
        </div>

        {p.bestFit ? (
          <div className="sec"><h3>Best-fit model</h3>
            <KV pairs={[["Model", p.bestFit.model], ["Factory", p.bestFit.supplier], ["Why it fits", p.bestFit.why], ["Key specs", p.bestFit.specs], ["Price", p.bestFit.price], ["MOQ", p.bestFit.moq], ["Lead time", p.bestFit.lead]]} />
          </div>
        ) : STAGES.indexOf(p.stage) >= 4 && !isRejected(p) ? (
          <div className="sec"><h3>Best-fit model</h3><p className="note">Waiting for factory replies and catalogues.</p></div>
        ) : null}

        <div className="sec" id="sec-5"><h3><em>5</em>Innovation assessment</h3>
          <KV pairs={[["What is different", n.different], ["Is the technology new", n.newTech], ["Easy to copy", n.replicable], ["Advantage for Ownair or Seznik", n.advantage]]} />
        </div>

        <div className="sec" id="sec-6"><h3><em>6</em>Final recommendation</h3>
          {typeof p.score === "number" ? (
            <div className="bars">
              {WEIGHTS.map(([key, label, max]) => {
                const v = typeof parts[key] === "number" ? parts[key] : null;
                return (
                  <div className="brow" key={key}>
                    <span>{label}</span>
                    <div className="btrack"><div className="bfill" style={{ width: (v == null ? 0 : Math.max(0, Math.min(100, (v / max) * 100))) + "%" }} /></div>
                    <span>{v == null ? "–" : v} / {max}</span>
                  </div>
                );
              })}
            </div>
          ) : <p className="note">Not scored yet. The daily scan scores it in its next run.</p>}
          {p.scoreNote && <p className="note">{p.scoreNote}</p>}
          <KV pairs={[["Market opportunity", r.opportunity], ["Key risks", r.risks], ["Next steps", r.next]]} />
        </div>

        <div className="sec"><h3>Sources</h3>
          <p className="note" style={{ margin: "0 0 6px" }}>
            {sources.length ? sources.map((x, k) => <span key={k}>{k > 0 && ", "}<ExtLink text={x.t || "Source"} href={x.u} /></span>) : "None recorded."}
          </p>
          <p className="note" style={{ margin: 0 }}>Added {p.added || ""}{p.updated ? " · updated " + p.updated : ""}</p>
        </div>
      </div>
    </>
  );
}

/* ---------- supplier inquiry form ---------- */

export type InquiryDraft = Omit<Inquiry, "id" | "updated" | "channel"> & { id?: string };

type FormProps = {
  draft: InquiryDraft;
  productName: string;
  onClose: () => void;
  onSave: (d: InquiryDraft, status: string) => void;
  onDelete: (id: string) => void;
  onToast: (m: string) => void;
  /** Is a mailbox set up on the site? */
  mailOn: boolean;
  /** Saves the inquiry as approved and sends it by email. */
  onSend: (d: InquiryDraft) => Promise<void>;
};

export function InquiryForm({ draft, productName, onClose, onSave, onDelete, onToast, mailOn, onSend }: FormProps) {
  // Sending asks for a second click within six seconds.
  const [armed, setArmed] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 6000);
    return () => clearTimeout(t);
  }, [armed]);
  const [supplier, setSupplier] = useState(draft.supplier);
  const [url, setUrl] = useState(draft.url);
  const [email, setEmail] = useState(draft.email || "");
  const [body, setBody] = useState(draft.body);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  const current = (): InquiryDraft => ({ ...draft, supplier: supplier.trim(), url: url.trim(), email: email.trim(), body });

  const copy = async () => {
    try { await navigator.clipboard.writeText(body); onToast("Message copied."); }
    catch { onToast("Copy was blocked. Select the text and copy it by hand."); }
  };

  return (
    <>
      <div className="dhead">
        <div className="dtitle">
          <div>
            <div className="eyebrow">Supplier inquiry · {draft.status || "Draft"}</div>
            <h2 id="dtitle">{productName || "Inquiry"}</h2>
          </div>
          <div className="dside"><button className="btn ghost" type="button" onClick={onClose}>Close</button></div>
        </div>
      </div>
      <div className="dbody">
        <div className="dlg">
          <div><label htmlFor="isup">Supplier</label>
            <input className="field" id="isup" type="text" ref={first} value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Supplier name or Alibaba store" /></div>
          <div><label htmlFor="iurl">Alibaba link</label>
            <input className="field" id="iurl" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.alibaba.com/…" /></div>
          <div><label htmlFor="iemail">Supplier email (needed for Send email)</label>
            <input className="field" id="iemail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@supplier.com" /></div>
          {draft.sentAt && <p className="note" style={{ margin: 0 }}>Sent by email to {draft.sentTo || draft.email} on {draft.sentAt}.</p>}
          <div><label htmlFor="ibody">Message</label>
            <textarea className="field" id="ibody" value={body} onChange={(e) => setBody(e.target.value)} /></div>
          <div className="dact">
            <button className="btn" type="button" onClick={() => onSave(current(), "Draft")}>Save draft</button>
            {draft.status !== "Approved" && <button className="btn ghost" type="button" onClick={() => onSave(current(), "Approved")}>Save and approve</button>}
            <button className="btn ghost" type="button" onClick={copy}>Copy message</button>
            {draft.id && <button className="btn ghost" type="button" onClick={() => onDelete(draft.id as string)}>Delete</button>}
          </div>
          {draft.status !== "Sent" && (
            <div className="sendrow">
              <button className="btn" type="button" disabled={!mailOn || sending || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(email.trim()) || !body.trim()}
                onClick={async () => {
                  if (!armed) { setArmed(true); return; }
                  setArmed(false); setSending(true);
                  try { await onSend(current()); } finally { setSending(false); }
                }}>
                {sending ? "Sending…" : armed ? `Click again to send to ${email.trim()}` : "Approve and send email"}
              </button>
              <span className="note">
                {!mailOn ? "Email sending is not set up on this site yet. Add the mailbox settings in Vercel to use this button."
                  : !email.trim() ? "Add the supplier's email above to send from here."
                  : "Sends this message once, from the company mailbox, and marks the inquiry as sent."}
              </span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
