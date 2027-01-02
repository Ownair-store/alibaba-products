"use client";
import { useEffect, useRef, useState } from "react";
import { FLOW, HI, isRejected, safeUrl } from "@/lib/constants";
import type { Product } from "@/lib/types";

const RING = 138.23; // circumference of the r=22 ring

export function ScoreRing({ p }: { p: Product }) {
  if (typeof p.score !== "number") return <span className="ring na">n/a</span>;
  const off = RING * (1 - Math.max(0, Math.min(100, p.score)) / 100);
  const cls = isRejected(p) ? " rej" : p.score >= HI ? " hi" : "";
  return (
    <span className={"ring" + cls} role="img" aria-label={`Score ${p.score} out of 100`}>
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle className="rt" cx="26" cy="26" r="22" />
        <circle className="rv" cx="26" cy="26" r="22" style={{ strokeDashoffset: off }} />
      </svg>
      <b>{p.score}</b>
    </span>
  );
}

export function StageSegs({ stage, big }: { stage: string; big?: boolean }) {
  const i = FLOW.indexOf(stage);
  return (
    <div className={"segs" + (big ? " big" : "")} aria-hidden="true">
      {FLOW.map((s, k) => <i key={s} className={k <= i ? "on" : undefined} />)}
    </div>
  );
}

export function StageCell({ p }: { p: Product }) {
  if (isRejected(p)) return <span className="pill s-crowd">Rejected</span>;
  const i = Math.max(0, FLOW.indexOf(p.stage));
  return (
    <div className="stg">
      <b>{p.stage || "Discovered"}</b>
      <StageSegs stage={p.stage} />
      <small>Step {i + 1} of {FLOW.length}</small>
    </div>
  );
}

/** A number that counts up once, when it first appears. */
export function Count({ n }: { n: number }) {
  const [v, setV] = useState(n);
  useEffect(() => {
    if (!n || window.matchMedia("(prefers-reduced-motion:reduce)").matches) { setV(n); return; }
    let raf = 0, t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const k = Math.min(1, (t - t0) / 650);
      setV(Math.round(n * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { setV(n); }, [n]);
  return <>{v}</>;
}

export function KV({ pairs }: { pairs: [string, string | undefined][] }) {
  const rows = pairs.filter((x) => x[1]);
  if (!rows.length)
    return <p className="note">Not researched yet. The daily scan fills this in as the product moves through the stages.</p>;
  return (
    <dl className="kv">
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}

export function ExtLink({ text, href }: { text: string; href?: string }) {
  const u = safeUrl(href);
  return u ? <a href={u} target="_blank" rel="noopener noreferrer">{text}</a> : <>{text}</>;
}

/** A product photo from a link. Shows a loading shimmer until the picture arrives, and nothing if there is no link or it fails. */
export function ProductPhoto({ src, alt, className }: { src?: string; alt: string; className: string }) {
  const u = safeUrl(src);
  const [state, setState] = useState<"load" | "ok" | "bad">("load");
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // A picture that is already in the browser's cache is complete before onLoad can fire.
    const el = ref.current;
    setState(el && el.complete && el.naturalWidth > 0 ? "ok" : "load");
  }, [u]);
  if (!u || state === "bad") return null;
  // The pictures sit on other sites, so a plain img is used and no referrer is sent.
  return (
    <div className={`${className} ph${state === "ok" ? " ready" : ""}`}>
      {state !== "ok" && <span className="phload" role="status" aria-label="Loading photo"><i /></span>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={ref} src={u} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer"
        onLoad={() => setState("ok")} onError={() => setState("bad")} />
    </div>
  );
}
