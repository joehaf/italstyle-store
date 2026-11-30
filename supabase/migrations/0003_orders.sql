-- 0003: online orders paid by card through PagueloFácil.
-- Only the website's server (service role key) reads or writes orders:
-- RLS is on with no policies, so the public (anon) key sees nothing.
-- Safe to run more than once.

create table if not exists orders (
  id              uuid primary key default gen_random_uuid(),
  number          bigint generated always as identity (start with 1001) unique,
  status          text not null default 'pending'
                  check (status in ('pending', 'paid', 'failed', 'cancelled')),
  -- customer
  customer_name   text not null,
  email           text not null,
  phone           text not null,
  delivery        text not null check (delivery in ('pickup', 'shipping')),
  address         text,
  notes           text,
  -- amounts in USD, recalculated on the server from the catalog
  items           jsonb not null,          -- [{slug, name, styleCode, size, qty, price, category}]
  subtotal        numeric(10,2) not null,
  discount        numeric(10,2) not null default 0,
  shipping        numeric(10,2) not null default 0,
  total           numeric(10,2) not null check (total >= 1),
  -- PagueloFácil
  pf_env          text not null default 'sandbox',
  pf_link_code    text,                    -- LK-… (one-time payment link)
  pf_cod_oper     text,                    -- operation code of the approved payment
  pf_card         text,                    -- VISA / MC …
  pf_last         jsonb,                   -- last transaction record we verified
  created_at      timestamptz not null default now(),
  paid_at         timestamptz,
  updated_at      timestamptz not null default now()
);

create index if not exists orders_status_created on orders (status, created_at desc);
create index if not exists orders_cod_oper on orders (pf_cod_oper);

alter table orders enable row level security;
revoke all on orders from anon, authenticated;
