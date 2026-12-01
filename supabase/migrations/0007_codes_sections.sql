-- 0007: promo codes and hand-edited sections (both managed in /admin).
-- Safe to run more than once.

-- ─── Promo codes (only the website's server reads them) ─────────────────────
create table if not exists promo_codes (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique check (code = upper(code) and length(code) between 3 and 30),
  percent            numeric(5,2) not null check (percent > 0 and percent <= 90),
  max_discount       numeric(10,2) check (max_discount is null or max_discount > 0),   -- cap in $
  min_subtotal       numeric(10,2) check (min_subtotal is null or min_subtotal >= 0),  -- minimum purchase
  starts_at          timestamptz,
  expires_at         timestamptz,
  max_uses           int check (max_uses is null or max_uses > 0),
  one_per_customer   boolean not null default false,
  include_sale_items boolean not null default true,
  active             boolean not null default true,
  uses               int not null default 0,
  note               text,
  created_at         timestamptz not null default now()
);
alter table promo_codes enable row level security;
revoke all on promo_codes from anon, authenticated;

alter table orders add column if not exists promo_code    text;
alter table orders add column if not exists code_discount numeric(10,2) not null default 0;

-- Counted when an order using the code is paid.
create or replace function public.use_promo_code(c text) returns void
  language sql security definer set search_path = public
as $$ update promo_codes set uses = uses + 1 where code = upper(c) $$;
revoke execute on function public.use_promo_code(text) from public, anon, authenticated;

-- ─── Sections edited by hand: add or remove a product from a collection ─────
-- section = collection slug (camisas, trajes, ceremonia, nuevos…) or
-- inicio-seleccion / inicio-nuevos for the home page carousels.
create table if not exists section_overrides (
  id            bigserial primary key,
  section       text not null,
  product_slug  text not null,
  mode          text not null check (mode in ('add', 'remove')),
  created_at    timestamptz not null default now(),
  unique (section, product_slug)
);
alter table section_overrides enable row level security;
drop policy if exists "public read section overrides" on section_overrides;
create policy "public read section overrides" on section_overrides for select to anon, authenticated using (true);
grant select on section_overrides to anon, authenticated;
