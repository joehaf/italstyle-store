-- Italstyle store: storefront support (run after 0001).
-- Supabase → SQL Editor → New query → paste → Run. Safe to re-run.

-- ─────────────────────────────────────────────────────────────────────────────
-- store_settings: one row of switches the website reads.
-- catalog_preview = true  → the site shows DRAFT products too (with photo
--                           placeholders), so you can see it with real data
--                           before anything is published.
-- catalog_preview = false → only products you PUBLISHED, with ≥ 1 photo.
-- Turn preview off before launch:
--   update store_settings set catalog_preview = false where id = 1;
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists store_settings (
  id               int primary key default 1 check (id = 1),
  catalog_preview  boolean not null default true,
  updated_at       timestamptz not null default now()
);
insert into store_settings (id) values (1) on conflict (id) do nothing;

alter table store_settings enable row level security;
drop policy if exists "public read settings" on store_settings;
create policy "public read settings" on store_settings
  for select to anon, authenticated using (true);

create or replace function public.catalog_preview() returns boolean
  language sql stable security definer set search_path = public
as $$ select coalesce((select catalog_preview from store_settings where id = 1), false) $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Public read rules: published products always; drafts only in preview.
-- Hidden products are never public. sync_runs stays private.
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists "public read published products" on products;
create policy "public read published products" on products
  for select to anon, authenticated
  using (status = 'published' or (status = 'draft' and public.catalog_preview()));

drop policy if exists "public read variants of published products" on variants;
create policy "public read variants of published products" on variants
  for select to anon, authenticated
  using (exists (select 1 from products p where p.id = variants.product_id
                 and (p.status = 'published' or (p.status = 'draft' and public.catalog_preview()))));

drop policy if exists "public read images of published products" on product_images;
create policy "public read images of published products" on product_images
  for select to anon, authenticated
  using (exists (select 1 from products p where p.id = product_images.product_id
                 and (p.status = 'published' or (p.status = 'draft' and public.catalog_preview()))));

-- ─────────────────────────────────────────────────────────────────────────────
-- When InterFuerza created each variant (synced field) → "Nuevos ingresos".
-- ─────────────────────────────────────────────────────────────────────────────
alter table variants add column if not exists ifx_created_at timestamptz;

-- ─────────────────────────────────────────────────────────────────────────────
-- Newsletter sign-ups from the website footer. Visitors can only INSERT;
-- nobody but you (service role / dashboard) can read the list.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists newsletter_signups (
  id          bigserial primary key,
  email       text not null unique,
  created_at  timestamptz not null default now()
);
alter table newsletter_signups enable row level security;
drop policy if exists "anyone can sign up" on newsletter_signups;
create policy "anyone can sign up" on newsletter_signups
  for insert to anon, authenticated
  with check (length(email) <= 254 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');

-- Explicit grants (harmless if Supabase already granted them; RLS still applies).
grant select on products, variants, product_images, store_settings to anon, authenticated;
grant insert on newsletter_signups to anon, authenticated;
grant usage, select on sequence newsletter_signups_id_seq to anon, authenticated;
