-- 0006: launch.
-- 1. Products show automatically: any product that is not 'hidden' can be read
--    by the website, which lists it once it has a photo. New products from
--    InterFuerza (status 'draft') appear as soon as they get photos; hide one
--    from /admin/productos to take it off the site.
-- 2. ITBMS (7%) stored on each order.
-- Safe to run more than once.

drop policy if exists "public read published products" on products;
create policy "public read published products" on products
  for select to anon, authenticated
  using (status <> 'hidden');

drop policy if exists "public read variants of published products" on variants;
create policy "public read variants of published products" on variants
  for select to anon, authenticated
  using (exists (select 1 from products p where p.id = variants.product_id and p.status <> 'hidden'));

drop policy if exists "public read images of published products" on product_images;
create policy "public read images of published products" on product_images
  for select to anon, authenticated
  using (exists (select 1 from products p where p.id = product_images.product_id and p.status <> 'hidden'));

alter table orders add column if not exists tax numeric(10,2) not null default 0;   -- ITBMS included in total
