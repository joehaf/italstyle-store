-- 0005: merged references keep their own stock.
-- Each InterFuerza item stays its own variant row; these columns say which
-- code (and item number) it really is, so orders can name the code to take.
-- Safe to run more than once.
alter table variants add column if not exists source_style text;   -- Marca as in InterFuerza, e.g. CONG80-R300
alter table variants add column if not exists item_number  text;   -- e.g. CONG80-R300-JTEBLU50
