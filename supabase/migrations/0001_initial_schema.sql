-- Italstyle store: Phase 1 schema (ECOMMERCE_PLAN.md §3)
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to re-run: every statement is idempotent.

-- ─────────────────────────────────────────────────────────────────────────────
-- products: one row per style + colour = one product page
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists products (
  id             uuid primary key default gen_random_uuid(),
  style_code     text not null,          -- InterFuerza Producto.Marca
  color          text not null,          -- Producto.Category_L2 (title-cased)
  category       text not null,          -- normalizeCategory(Producto.Category_L1)
  slug           text unique not null,   -- set once at creation, e.g. 'shirt-azul-xuom48-1428'
  -- ── Editorial fields: YOU own these; the sync NEVER writes them ──
  name_es        text,
  name_en        text,
  description_es text,
  description_en text,
  composition    text,                   -- '100% lino'
  care           text,
  fit            text,                   -- slim / regular
  status         text not null default 'draft'
                 check (status in ('draft', 'published', 'hidden')),
  featured       boolean not null default false,
  first_seen_at  timestamptz not null default now(),
  unique (style_code, color)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- variants: one row per size
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists variants (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references products(id) on delete cascade,
  ifx_id           text unique not null, -- InterFuerza Producto.id
  size             text not null,
  size_sort        int,                  -- 44<46<48 and S<M<L<XL<XXL<XXX
  -- ── Synced fields: the sync job owns these ──
  price            numeric(10,2),
  stock_total      int not null default 0,   -- sum of Available over ALL bodegas
  stock_by_bodega  jsonb not null default '{}'::jsonb,  -- {"Tienda Multiplaza": 3, "Bodega": 5}
  stock_online     int not null default 0,   -- allowed bodegas − buffer (plan §5)
  last_seen_at     timestamptz,              -- last sync that saw this variant
  updated_at       timestamptz not null default now()
);
create index if not exists variants_product_id_idx   on variants (product_id);
create index if not exists variants_last_seen_at_idx on variants (last_seen_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- product_images
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products(id) on delete cascade,
  url         text not null,
  position    int not null default 0,    -- 0 = main image
  alt_es      text
);
create index if not exists product_images_product_id_idx on product_images (product_id, position);

-- ─────────────────────────────────────────────────────────────────────────────
-- sync_runs: one row per sync run (audit trail + health check)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists sync_runs (
  id             bigserial primary key,
  kind           text not null check (kind in ('full', 'stock')),
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  status         text not null default 'running'
                 check (status in ('running', 'ok', 'failed', 'aborted')),
  pages          int,
  variants_seen  int,                    -- variants after mapping, filtering and dedupe
  created        int,                    -- new products + new variants
  updated        int,                    -- existing variants refreshed
  zeroed         int,                    -- variants that disappeared → stock 0
  error          text
);
create index if not exists sync_runs_started_at_idx on sync_runs (kind, started_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- The sync job uses the service-role key, which bypasses RLS. Everyone else
-- (the future storefront using the anon key) can only READ published
-- products and their variants/images. sync_runs is private.
-- ─────────────────────────────────────────────────────────────────────────────
alter table products       enable row level security;
alter table variants       enable row level security;
alter table product_images enable row level security;
alter table sync_runs      enable row level security;

drop policy if exists "public read published products" on products;
create policy "public read published products" on products
  for select to anon, authenticated
  using (status = 'published');

drop policy if exists "public read variants of published products" on variants;
create policy "public read variants of published products" on variants
  for select to anon, authenticated
  using (exists (select 1 from products p where p.id = variants.product_id and p.status = 'published'));

drop policy if exists "public read images of published products" on product_images;
create policy "public read images of published products" on product_images
  for select to anon, authenticated
  using (exists (select 1 from products p where p.id = product_images.product_id and p.status = 'published'));
