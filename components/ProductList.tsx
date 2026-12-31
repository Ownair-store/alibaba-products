"use client";
import { STATUS, isDemandUnique } from "@/lib/constants";
import type { Product } from "@/lib/types";
import { ScoreRing, StageCell } from "./ui";

type Props = {
  products: Product[];
  total: number;
  loading: boolean;
  error: string;
  cards: boolean;
  /** Changing this replays the row entrance animation. */
  animKey: number;
  onOpen: (id: string) => void;
};

export default function ProductList({ products, loading, error, cards, animKey, onOpen }: Props) {
  let body;
  if (error) {
    body = <tr className="plain"><td colSpan={5} className="empty">{error}</td></tr>;
  } else if (loading) {
    body = Array.from({ length: 5 }, (_, k) => (
      <tr className="plain" aria-hidden="true" key={k}>
        <td className="c-score"><span className="sk c" /></td>
        <td className="c-name"><span className="sk" style={{ width: "70%" }} /><span className="sk" style={{ width: "45%", marginTop: 8 }} /></td>
        <td className="c-use"><span className="sk" /><span className="sk" style={{ width: "80%", marginTop: 8 }} /></td>
        <td className="c-india"><span className="sk" style={{ width: "60%" }} /></td>
        <td className="c-stage"><span className="sk" style={{ width: "70%" }} /></td>
      </tr>
    ));
  } else if (!products.length) {
    body = <tr className="plain"><td colSpan={5} className="empty">No products match. Clear the filters or try another search.</td></tr>;
  } else {
    body = products.map((p, i) => {
      const s = STATUS[p.st] || STATUS.unk;
      const n = (p.suppliers || []).length;
      return (
        <tr
          key={p.id}
          tabIndex={0}
          style={{ ["--i" as string]: Math.min(i, 14) }}
          onClick={() => onOpen(p.id)}
          onKeyDown={(e) => { if (e.key === "Enter") onOpen(p.id); }}
        >
          <td className="c-score"><ScoreRing p={p} /></td>
          <td className="c-name">
            <div className="pname">{p.name}</div>
            <div className="pref">{p.ref}</div>
            <div className="chips">
              {p.origin === "request" && <span className="pill s-open">Your request</span>}
              {p.research === "running" && <span className="pill s-unk">Queued for the next scan</span>}
              {p.research === "failed" && <span className="pill s-crowd">Research failed</span>}
              {isDemandUnique(p) && <span className="pill s-open">In demand and unique</span>}
              <span className="chip">{p.cat}</span>
              <span className="chip">{p.region}</span>
              {n > 0 && <span className="chip">{n} factor{n === 1 ? "y" : "ies"}</span>}
            </div>
          </td>
          <td className="c-use">{p.use}</td>
          <td className="c-india">
            <span className={"pill " + s.cls}>{s.label}</span>
            <div className="note c-note">{p.note}</div>
          </td>
          <td className="c-stage"><StageCell p={p} /></td>
        </tr>
      );
    });
  }
  return (
    <div className={"tablebox" + (cards ? " cards" : "")}>
      <table className="list">
        <thead>
          <tr><th>Score</th><th>Product</th><th>What it does</th><th>India today</th><th>Sourcing stage</th></tr>
        </thead>
        <tbody key={animKey} className="anim">{body}</tbody>
      </table>
    </div>
  );
}
