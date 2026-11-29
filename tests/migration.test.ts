import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql = readFileSync(new URL('../supabase/migrations/0001_initial_schema.sql', import.meta.url), 'utf8');

test('migration runs on Postgres, is re-runnable, and RLS hides drafts + sync_runs', async () => {
  const db = new PGlite();
  // Roles Supabase provides out of the box
  await db.exec(`create role anon nologin; create role authenticated nologin; grant usage on schema public to anon;`);
  await db.exec(sql);
  await db.exec(sql);   // idempotent

  await db.exec(`
    grant select on all tables in schema public to anon;
    insert into products(style_code, color, category, slug) values ('A','Azul','Shirt','a'), ('B','Rojo','Shirt','b');
    update products set status = 'published' where style_code = 'B';
    insert into variants(product_id, ifx_id, size) select id, style_code || '-1', 'M' from products;
    insert into sync_runs(kind) values ('full');
    -- what the sync does for an existing product: ON CONFLICT DO NOTHING
    insert into products(style_code, color, category, slug) values ('A','Azul','Polo','zz') on conflict (style_code, color) do nothing;
  `);
  const a = await db.query<{ category: string; status: string; n: number }>(
    `select category, status, (select count(*)::int from products) as n from products where style_code = 'A'`);
  assert.deepEqual(a.rows[0], { category: 'Shirt', status: 'draft', n: 2 });

  await assert.rejects(db.exec(`update products set status = 'live'`), /check/i);

  await db.exec('set role anon');
  const seen = await db.query<{ style_code: string }>('select style_code from products');
  assert.deepEqual(seen.rows.map(r => r.style_code), ['B']);
  assert.equal((await db.query('select * from variants')).rows.length, 1);
  assert.equal((await db.query('select * from sync_runs')).rows.length, 0);
  await db.close();
});
