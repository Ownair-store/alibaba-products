/**
 * Data layer. The screens only talk to the Store interface, so the data source can change
 * without touching any component.
 *
 *  - Local store: bundled sample data (data/seed.json). Changes are kept in this browser only.
 *  - Supabase store: used when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set.
 *    Tables are described in supabase/schema.sql.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import seed from "@/data/seed.json";
import { STAGES } from "./constants";
import type { Inquiry, Meta, PanelData, Product } from "./types";

export interface Store {
  mode: "local" | "supabase";
  load(): Promise<PanelData>;
  createProduct(id: string, data: Omit<Product, "id">): Promise<void>;
  updateProduct(id: string, patch: Partial<Product>): Promise<void>;
  saveInquiry(id: string, data: Omit<Inquiry, "id">): Promise<void>;
  deleteInquiry(id: string): Promise<void>;
}

const TEXT_FIELDS = ["name", "ref", "vendor", "cat", "use", "price", "seen", "note", "region", "stage"] as const;

/** Makes sure every product has the fields the screens rely on. */
export function normalise(id: string, raw: Record<string, unknown>): Product {
  const x = { ...raw, id } as Record<string, unknown>;
  for (const k of TEXT_FIELDS) x[k] = x[k] == null ? "" : String(x[k]);
  if (!x.cat) x.cat = "Other";
  if (!x.region) x.region = "Global";
  if (!STAGES.includes(x.stage as string)) x.stage = "Discovered";
  if (typeof x.score !== "number") x.score = null;
  if (typeof x.st !== "string") x.st = "unk";
  return x as unknown as Product;
}

/* ---------- local store ---------- */

const KEY = "alibaba-products-local-v1";
type Overlay = { products: Record<string, Record<string, unknown>>; inquiries: Record<string, Omit<Inquiry, "id"> | null> };

function readOverlay(): Overlay {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { products: o.products || {}, inquiries: o.inquiries || {} };
  } catch {
    return { products: {}, inquiries: {} };
  }
}
function writeOverlay(o: Overlay) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* storage unavailable: changes last until reload */ }
}

class LocalStore implements Store {
  mode = "local" as const;
  private overlay: Overlay = { products: {}, inquiries: {} };
  private loaded = false;

  private ensure() { if (!this.loaded) { this.overlay = readOverlay(); this.loaded = true; } }

  async load(): Promise<PanelData> {
    this.ensure();
    const base: Record<string, Record<string, unknown>> = {};
    for (const p of (seed as { products: Record<string, unknown>[] }).products) base[p.id as string] = p;
    for (const [id, patch] of Object.entries(this.overlay.products)) base[id] = { ...(base[id] || {}), ...patch };
    const products = Object.entries(base).map(([id, d]) => normalise(id, d)).filter((p) => p.name);
    const inquiries = Object.entries(this.overlay.inquiries)
      .filter(([, d]) => d)
      .map(([id, d]) => ({ ...(d as Omit<Inquiry, "id">), id }));
    return { products, inquiries, meta: (seed as { meta: Meta }).meta };
  }
  async createProduct(id: string, data: Omit<Product, "id">) {
    this.ensure(); this.overlay.products[id] = data as Record<string, unknown>; writeOverlay(this.overlay);
  }
  async updateProduct(id: string, patch: Partial<Product>) {
    this.ensure(); this.overlay.products[id] = { ...(this.overlay.products[id] || {}), ...patch }; writeOverlay(this.overlay);
  }
  async saveInquiry(id: string, data: Omit<Inquiry, "id">) {
    this.ensure(); this.overlay.inquiries[id] = data; writeOverlay(this.overlay);
  }
  async deleteInquiry(id: string) {
    this.ensure(); this.overlay.inquiries[id] = null; writeOverlay(this.overlay);
  }
}

/* ---------- Supabase store ---------- */

class SupabaseStore implements Store {
  mode = "supabase" as const;
  constructor(private db: SupabaseClient) {}

  async load(): Promise<PanelData> {
    const [p, i, m] = await Promise.all([
      this.db.from("products").select("id,data"),
      this.db.from("inquiries").select("id,data"),
      this.db.from("meta").select("id,data").eq("id", "scan").maybeSingle(),
    ]);
    if (p.error) throw p.error;
    if (i.error) throw i.error;
    return {
      products: (p.data || []).map((r) => normalise(r.id, r.data || {})).filter((x) => x.name),
      inquiries: (i.data || []).map((r) => ({ ...(r.data as Omit<Inquiry, "id">), id: r.id })),
      meta: (m.data?.data as Meta) || {},
    };
  }
  async createProduct(id: string, data: Omit<Product, "id">) {
    const { error } = await this.db.from("products").insert({ id, data });
    if (error) throw error;
  }
  async updateProduct(id: string, patch: Partial<Product>) {
    const cur = await this.db.from("products").select("data").eq("id", id).single();
    if (cur.error) throw cur.error;
    const { error } = await this.db.from("products").update({ data: { ...(cur.data.data || {}), ...patch } }).eq("id", id);
    if (error) throw error;
  }
  async saveInquiry(id: string, data: Omit<Inquiry, "id">) {
    const { error } = await this.db.from("inquiries").upsert({ id, data });
    if (error) throw error;
  }
  async deleteInquiry(id: string) {
    const { error } = await this.db.from("inquiries").delete().eq("id", id);
    if (error) throw error;
  }
}

/* ---------- which one is in use ---------- */

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = URL && ANON ? createClient(URL, ANON) : null;

export const store: Store = supabase ? new SupabaseStore(supabase) : new LocalStore();
