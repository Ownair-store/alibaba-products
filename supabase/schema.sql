-- Alibaba Products: tables for the Supabase data source.
-- Each row keeps the whole record in a jsonb "data" column, in the same shape the
-- Claude panel uses, so the daily scan can write the same fields to either place.

create table if not exists public.products (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.inquiries (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.meta (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();
drop trigger if exists inquiries_touch on public.inquiries;
create trigger inquiries_touch before update on public.inquiries
  for each row execute function public.touch_updated_at();
drop trigger if exists meta_touch on public.meta;
create trigger meta_touch before update on public.meta
  for each row execute function public.touch_updated_at();

-- Only signed-in users can read or change anything. Nothing is public.
alter table public.products enable row level security;
alter table public.inquiries enable row level security;
alter table public.meta enable row level security;

drop policy if exists "signed-in read products" on public.products;
create policy "signed-in read products" on public.products for select to authenticated using (true);
drop policy if exists "signed-in write products" on public.products;
create policy "signed-in write products" on public.products for all to authenticated using (true) with check (true);

drop policy if exists "signed-in read inquiries" on public.inquiries;
create policy "signed-in read inquiries" on public.inquiries for select to authenticated using (true);
drop policy if exists "signed-in write inquiries" on public.inquiries;
create policy "signed-in write inquiries" on public.inquiries for all to authenticated using (true) with check (true);

drop policy if exists "signed-in read meta" on public.meta;
create policy "signed-in read meta" on public.meta for select to authenticated using (true);

-- Turn off public sign-ups in Supabase (Authentication > Sign In / Providers) and add
-- users by hand, otherwise anyone could create an account and read the data.
