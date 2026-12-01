-- 0004: admin area (/admin): sales on products, order handling.
-- The inventory sync never updates existing products, so sales set here stay.
-- Safe to run more than once.

-- Sale: either a % off every size's price, or one fixed sale price. Null = no sale.
alter table products add column if not exists sale_percent numeric(5,2);
alter table products add column if not exists sale_price   numeric(10,2);
alter table products drop constraint if exists products_sale_percent_range;
alter table products add constraint products_sale_percent_range check (sale_percent is null or (sale_percent > 0 and sale_percent < 100));
alter table products drop constraint if exists products_sale_price_positive;
alter table products add constraint products_sale_price_positive check (sale_price is null or sale_price > 0);
alter table products drop constraint if exists products_one_sale_kind;
alter table products add constraint products_one_sale_kind check (sale_percent is null or sale_price is null);

-- Order handling by the team
alter table orders add column if not exists ifx_entered_at timestamptz;   -- sale entered in InterFuerza
alter table orders add column if not exists delivered_at   timestamptz;   -- picked up / delivered
