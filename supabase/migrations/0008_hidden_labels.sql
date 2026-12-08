-- 0008: a label for hidden products ("PV 2026 retirado", "Rebajas noviembre"),
-- so a whole batch can be found and shown again from /admin/productos/fotos.
-- Safe to run more than once.

alter table products add column if not exists hidden_label text;
alter table products add column if not exists hidden_at    timestamptz;

create index if not exists products_hidden_label_idx on products (hidden_label) where hidden_label is not null;
