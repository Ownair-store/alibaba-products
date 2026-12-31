/** Browser-side calls to this site's own API. */
import { STAGES } from "./constants";
import type { Inquiry, Meta, Product } from "./types";

export type Session = { email: string; mustChange: boolean };
export type Loaded = { mode: "database" | "sample"; mail: boolean; user: Session; products: Product[]; inquiries: Inquiry[]; meta: Meta };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message?: string) { super(message || code); }
}

async function call<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
    credentials: "same-origin",
    cache: "no-store",
  });
  let v: Record<string, unknown> = {};
  try { v = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new ApiError(res.status, String(v.error || "error"), typeof v.message === "string" ? v.message : undefined);
  return v as T;
}

const TEXT = ["name", "ref", "vendor", "cat", "use", "price", "seen", "note", "region", "stage"] as const;

/** Makes sure every product has the fields the screens rely on. */
export function normalise(id: string, raw: Record<string, unknown>): Product {
  const x = { ...raw, id } as Record<string, unknown>;
  for (const k of TEXT) x[k] = x[k] == null ? "" : String(x[k]);
  if (!x.cat) x.cat = "Other";
  if (!x.region) x.region = "Global";
  if (!STAGES.includes(x.stage as string)) x.stage = "Discovered";
  if (typeof x.score !== "number") x.score = null;
  if (typeof x.st !== "string") x.st = "unk";
  return x as unknown as Product;
}

type RawRow = { id: string; data: Record<string, unknown> };

export const api = {
  async load(): Promise<Loaded> {
    const v = await call<{ mode: Loaded["mode"]; mail?: boolean; user: Session; products: RawRow[]; inquiries: RawRow[]; meta: Meta }>("/api/data");
    return {
      mode: v.mode,
      mail: !!v.mail,
      user: v.user,
      meta: v.meta || {},
      products: v.products.map((r) => normalise(r.id, r.data || {})).filter((p) => p.name),
      inquiries: v.inquiries.map((r) => ({ ...(r.data as Omit<Inquiry, "id">), id: r.id })),
    };
  },
  login: (email: string, password: string) => call<{ ok: true }>("/api/auth/login", "POST", { email, password }),
  logout: () => call<{ ok: true }>("/api/auth/logout", "POST", {}),
  changePassword: (current: string, next: string) => call<{ ok: true }>("/api/auth/password", "POST", { current, next }),
  requestResearch: (name: string, requirements: string) => call<{ ok: true; id: string }>("/api/products", "POST", { name, requirements }),
  setStage: (id: string, stage: string) => call<{ ok: true }>(`/api/products/${encodeURIComponent(id)}`, "PATCH", { stage }),
  setImage: (id: string, img: string) => call<{ ok: true }>(`/api/products/${encodeURIComponent(id)}`, "PATCH", { img }),
  deleteSearch: (id: string) => call<{ ok: true }>(`/api/products/${encodeURIComponent(id)}`, "DELETE", {}),
  saveInquiry: (id: string, d: { pid: string; supplier: string; url: string; email?: string; body: string; status: string }) =>
    call<{ ok: true }>(`/api/inquiries/${encodeURIComponent(id)}`, "PUT", d),
  sendInquiry: (id: string) => call<{ ok: true; to: string }>(`/api/inquiries/${encodeURIComponent(id)}/send`, "POST", {}),
  deleteInquiry: (id: string) => call<{ ok: true }>(`/api/inquiries/${encodeURIComponent(id)}`, "DELETE", {}),
};
