-- Alibaba Products: database tables.
-- The site creates these by itself on first start (see lib/server/db.ts), so this file is for reference.
-- Each record keeps its fields in a jsonb "data" column, in the same shape the Claude panel uses,
-- so the daily scan writes the same fields here.

create table if not exists products (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table if not exists inquiries (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table if not exists meta (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());

-- Sign-in accounts. Passwords are scrypt hashes; add accounts with scripts/add-user.mjs.
create table if not exists app_users (
  id bigserial primary key,
  email text not null unique,
  password_hash text not null,
  must_change boolean not null default true,
  failed_count int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

-- Sessions. Only the SHA-256 hash of each session token is stored.
create table if not exists app_sessions (
  token_hash text primary key,
  user_id bigint not null references app_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
