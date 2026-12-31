"use client";
import { useEffect, useState } from "react";
import { HI, STATUS, isDemandUnique, isRejected } from "@/lib/constants";
import type { Product } from "@/lib/types";
import { ProductPhoto } from "./ui";

type Props = {
  products: Product[];
  loading: boolean;
  error: string;
  /** Changing this replays the card entrance animation. */
  animKey: number;
  emptyText: string;
  onOpen: (id: string) => void;
  /** When given, each card gets a Delete button (used for your own searches). */
  onDelete?: (id: string) => void;
};

/** One line about the first Alibaba factory: count, minimum order and price. */
function factoryLine(p: Product) {
  const list = p.suppliers || [];
  if (!list.length) return "No Alibaba factories listed yet";
  const first = list[0];
  const parts = [`${list.length} factor${list.length === 1 ? "y" : "ies"}`];
  if (first.moq) parts.push(`MOQ ${first.moq}`);
  if (first.price) parts.push(first.price);
  return parts.join(" · ");
}

export default function ProductList({ products, loading, error, animKey, emptyText, onOpen, onDelete }: Props) {
  // Delete asks for a second click within four seconds.
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  if (error) return <p className="gridmsg">{error}</p>;
  if (loading)
    return (
      <div className="grid" aria-hidden="true">
        {Array.from({ length: 8 }, (_, k) => (
          <div className="pcard" key={k}>
            <div className="pthumb"><span className="sk" style={{ width: "50%" }} /><span className="sk" style={{ width: 44, height: 34 }} /></div>
            <div className="pbody">
              <span className="sk" /><span className="sk" style={{ width: "70%" }} />
              <span className="sk" style={{ width: "45%", height: 20 }} /><span className="sk" style={{ width: "60%" }} />
            </div>
          </div>
        ))}
      </div>
    );
  if (!products.length) return <p className="gridmsg">{emptyText}</p>;

  return (
    <div className="grid anim" key={animKey}>
      {products.map((p, i) => {
        const s = STATUS[p.st] || STATUS.unk;
        const rejected = isRejected(p);
        return (
          <article className="pcard" key={p.id} style={{ ["--i" as string]: Math.min(i, 14) }}>
            <ProductPhoto src={p.img} alt={p.name} className="pphoto" />
            <div className="pthumb">
              <div className="ptags">
                <span className="pcat">{p.cat}</span>
                {!rejected && typeof p.score === "number" && p.score >= HI && <span className="ptop">Top find</span>}
              </div>
              <div className="pscore" role="img" aria-label={typeof p.score === "number" ? `Score ${p.score} out of 100` : "No score yet"}>
                <b>{typeof p.score === "number" ? p.score : "n/a"}</b>
                <span>score / 100</span>
              </div>
            </div>
            <div className="pbody">
              <h3 className="ptitle">{p.name}</h3>
              <div className="pprice">
                <b>{p.price || "Price not shown"}</b>
                <span>Retail price · {p.region}</span>
              </div>
              <div className="chips">
                <span className={"pill " + s.cls}>{s.label}</span>
                {p.research === "running" && <span className="pill s-unk">Queued for the next scan</span>}
                {p.research === "failed" && <span className="pill s-crowd">Research failed</span>}
                {isDemandUnique(p) && <span className="pill s-open">In demand and unique</span>}
              </div>
              <span className="pfact">{factoryLine(p)}</span>
              <span className="pstage">{rejected ? "Rejected" : p.stage || "Discovered"}</span>
              <div className="pbtns">
                <button className="btn ghost" type="button" onClick={() => onOpen(p.id)}>View details</button>
                {onDelete && (
                  <button
                    className="btn ghost sm"
                    type="button"
                    onClick={() => { if (armed === p.id) { setArmed(null); onDelete(p.id); } else setArmed(p.id); }}
                  >
                    {armed === p.id ? "Click again to delete" : "Delete"}
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
