/**
 * Server-only data access. Nothing in this folder is ever sent to the browser.
 *
 *  - With a database connection string in the environment (set by the Neon integration on Vercel),
 *    everything is read from and written to Postgres.
 *  - Without one, in local development only, the bundled sample data is served from memory.
 *    In production a missing connection string is an error, never a fallback to sample data.
 */
import { Pool } from "pg";
import seed from "@/data/seed.json";

export type Row = { id: string; data: Record<string, unknown> };
export type Loaded = { products: Row[]; inquiries: Row[]; meta: Record<string, unknown> };

export interface Backend {
  kind: "database" | "sample";
  load(): Promise<Loaded>;
  createProduct(id: string, data: Record<string, unknown>): Promise<void>;
  updateProduct(id: string, patch: Record<string, unknown>): Promise<boolean>;
  /** Deletes a typed request and its inquiries. Returns false if it is not a typed request. */
  deleteRequest(id: string): Promise<boolean>;
  saveInquiry(id: string, data: Record<string, unknown>): Promise<void>;
  deleteInquiry(id: string): Promise<void>;
}

/** The Neon integration names the variable DATABASE_URL, optionally with a prefix. */
export function connectionString(): string | undefined {
  const env = process.env;
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (env.POSTGRES_URL) return env.POSTGRES_URL;
  const key = Object.keys(env).find((k) => /(^|_)(DATABASE_URL|POSTGRES_URL)$/.test(k) && !/UNPOOLED|NON_POOLING/.test(k));
  return key ? env[key] : undefined;
}

/* ---------- Postgres ---------- */

const g = globalThis as unknown as { __apPool?: Pool; __apReady?: Promise<void> };

export function pool(): Pool {
  if (!g.__apPool) {
    const url = connectionString();
    if (!url) throw new Error("No database connection string is set.");
    g.__apPool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  }
  return g.__apPool;
}

const SCHEMA = `
create table if not exists products (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table if not exists inquiries (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table if not exists meta (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table if not exists app_users (
  id bigserial primary key,
  email text not null unique,
  password_hash text not null,
  must_change boolean not null default true,
  failed_count int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists app_sessions (
  token_hash text primary key,
  user_id bigint not null references app_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
`;

/** Creates the tables if they are missing and loads the shipped product list into an empty database. Runs once per server start. */
export function ready(): Promise<void> {
  if (!g.__apReady) {
    g.__apReady = (async () => {
      const db = pool();
      await db.query(SCHEMA);
      const { rows } = await db.query("select count(*)::int as n from products");
      if (rows[0].n === 0) {
        const s = seed as { products: Record<string, unknown>[]; meta: Record<string, unknown> };
        const list = s.products.map((p) => {
          const { id, ...data } = p;
          return { id, data };
        });
        const client = await db.connect();
        try {
          await client.query("begin");
          await client.query(
            "insert into products (id, data) select x->>'id', x->'data' from jsonb_array_elements($1::jsonb) x on conflict (id) do nothing",
            [JSON.stringify(list)],
          );
          await client.query("insert into meta (id, data) values ('scan', $1::jsonb) on conflict (id) do nothing", [JSON.stringify(s.meta)]);
          await client.query("commit");
        } catch (e) {
          await client.query("rollback");
          throw e;
        } finally {
          client.release();
        }
      }
    })().catch((e) => {
      g.__apReady = undefined; // let the next request try again
      throw e;
    });
  }
  return g.__apReady;
}

const pgBackend: Backend = {
  kind: "database",
  async load() {
    await ready();
    const db = pool();
    const [p, i, m] = await Promise.all([
      db.query("select id, data from products"),
      db.query("select id, data from inquiries"),
      db.query("select data from meta where id = 'scan'"),
    ]);
    return { products: p.rows, inquiries: i.rows, meta: m.rows[0]?.data || {} };
  },
  async createProduct(id, data) {
    await ready();
    await pool().query("insert into products (id, data) values ($1, $2::jsonb)", [id, JSON.stringify(data)]);
  },
  async updateProduct(id, patch) {
    await ready();
    const r = await pool().query("update products set data = data || $2::jsonb, updated_at = now() where id = $1", [id, JSON.stringify(patch)]);
    return (r.rowCount ?? 0) > 0;
  },
  async deleteRequest(id) {
    await ready();
    const client = await pool().connect();
    try {
      await client.query("begin");
      const r = await client.query("delete from products where id = $1 and data->>'origin' = 'request'", [id]);
      if ((r.rowCount ?? 0) > 0) await client.query("delete from inquiries where data->>'pid' = $1", [id]);
      await client.query("commit");
      return (r.rowCount ?? 0) > 0;
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  },
  async saveInquiry(id, data) {
    await ready();
    await pool().query(
      "insert into inquiries (id, data) values ($1, $2::jsonb) on conflict (id) do update set data = excluded.data, updated_at = now()",
      [id, JSON.stringify(data)],
    );
  },
  async deleteInquiry(id) {
    await ready();
    await pool().query("delete from inquiries where id = $1", [id]);
  },
};

/* ---------- sample data in memory (local development only) ---------- */

const mem = globalThis as unknown as { __apMem?: { products: Map<string, Record<string, unknown>>; inquiries: Map<string, Record<string, unknown>> } };

function memory() {
  if (!mem.__apMem) {
    const products = new Map<string, Record<string, unknown>>();
    for (const p of (seed as { products: Record<string, unknown>[] }).products) {
      const { id, ...data } = p;
      products.set(id as string, data);
    }
    mem.__apMem = { products, inquiries: new Map() };
  }
  return mem.__apMem;
}

const sampleBackend: Backend = {
  kind: "sample",
  async load() {
    const m = memory();
    return {
      products: [...m.products].map(([id, data]) => ({ id, data })),
      inquiries: [...m.inquiries].map(([id, data]) => ({ id, data })),
      meta: (seed as { meta: Record<string, unknown> }).meta,
    };
  },
  async createProduct(id, data) { memory().products.set(id, data); },
  async updateProduct(id, patch) {
    const m = memory(), cur = m.products.get(id);
    if (!cur) return false;
    m.products.set(id, { ...cur, ...patch });
    return true;
  },
  async deleteRequest(id) {
    const m = memory(), cur = m.products.get(id);
    if (!cur || cur.origin !== "request") return false;
    m.products.delete(id);
    for (const [k, v] of m.inquiries) if (v.pid === id) m.inquiries.delete(k);
    return true;
  },
  async saveInquiry(id, data) { memory().inquiries.set(id, data); },
  async deleteInquiry(id) { memory().inquiries.delete(id); },
};

/** Which backend this server uses, or null when production has no database connected. */
export function backend(): Backend | null {
  if (connectionString()) return pgBackend;
  if (process.env.NODE_ENV !== "production") return sampleBackend;
  return null;
}
