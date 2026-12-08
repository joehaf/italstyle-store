import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { percentOff, salePrice } from '../src/lib/sale';
import { filterProducts, type AdminProduct } from '../src/lib/admin/products';
import { buildCatalog, collectionView, type CatalogRows } from '../src/lib/catalog';

test('sale price: % off or fixed price, never above the regular price', () => {
  assert.equal(salePrice(100, { sale_percent: 30 }), 70);
  assert.equal(salePrice(54.99, { sale_percent: '25' }), 41.24);
  assert.equal(salePrice(100, { sale_price: 59.99 }), 59.99);
  assert.equal(salePrice(100, { sale_price: 120 }), 100, 'a "sale" above the price is ignored');
  assert.equal(salePrice(100, {}), 100);
  assert.equal(percentOff(100, 70), 30);
  assert.equal(percentOff(100, 100), null);
});

const row = (style: string, color: string, stock: number, extra: Partial<AdminProduct> = {}): AdminProduct => ({
  id: `${style}-${color}`, slug: `${style}-${color}`.toLowerCase(), style, color, colorLabel: color, category: 'Modular Jacket',
  name: `Saco cruzado ${color.toLowerCase()}`, status: 'draft', image: null, stock, sizes: [], regular: 199, price: 199,
  salePercent: null, salePrice: null, hex: '#22305A', hiddenLabel: null, createdAt: null, ...extra,
});

test('admin search: code fragment, words, stock below X, sold out hidden unless asked', () => {
  const rows = [row('CONG50-R300', 'Negro', 4), row('CONG50-R300', 'Azul', 1), row('CONG86-R330', 'Azul', 2), row('CONC11-1101', 'Blanco', 0, { category: 'Shirt', name: 'Camisa blanca' })];
  const f = { q: '', maxStock: null, withZero: false, sale: 'all' as const, category: '' };
  assert.deepEqual(filterProducts(rows, { ...f, q: 'cong50' }).map(r => r.id), ['CONG50-R300-Negro', 'CONG50-R300-Azul']);
  assert.deepEqual(filterProducts(rows, { ...f, q: 'saco azul' }).map(r => r.id), ['CONG50-R300-Azul', 'CONG86-R330-Azul']);
  assert.deepEqual(filterProducts(rows, { ...f, maxStock: 3 }).map(r => r.id), ['CONG50-R300-Azul', 'CONG86-R330-Azul']);
  assert.equal(filterProducts(rows, { ...f, q: 'camisa' }).length, 0, 'sold out hidden');
  assert.equal(filterProducts(rows, { ...f, q: 'camisa', withZero: true }).length, 1);
  const onSale = [row('A', 'X', 1, { price: 150 }), row('B', 'Y', 1)];
  assert.deepEqual(filterProducts(onSale, { ...f, sale: 'yes' }).map(r => r.style), ['A']);
  assert.deepEqual(filterProducts(onSale, { ...f, sale: 'no' }).map(r => r.style), ['B']);
});

test('storefront: sale price, crossed-out price, badge %, Rebajas collection, checkout uses the sale price', () => {
  const p = (id: string, extra = {}) => ({ id, style_code: 'S-' + id, color: 'Blu', category: 'Shirt', slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status: 'published', featured: false, ...extra });
  const rows: CatalogRows = {
    preview: false,
    products: [p('sale', { sale_percent: 30 }), p('fixed', { sale_price: 39.99 }), p('full')],
    variants: ['sale', 'fixed', 'full'].map(id => ({ product_id: id, size: '40', size_sort: 1, price: 59.99, stock_online: 2, stock_by_bodega: {}, ifx_created_at: null })),
    images: ['sale', 'fixed', 'full'].map(id => ({ product_id: id, url: `https://x/${id}.jpg`, position: 0, alt_es: null })),
  };
  const c = buildCatalog(rows, 'supabase');
  const by = (s: string) => c.products.find(x => x.slug === s)!;
  assert.deepEqual([by('sale').price, by('sale').compareAt, by('sale').salePct], [41.99, 59.99, 30]);
  assert.deepEqual([by('fixed').price, by('fixed').compareAt, by('fixed').salePct], [39.99, 59.99, 33]);
  assert.deepEqual([by('full').price, by('full').compareAt, by('full').salePct], [59.99, null, null]);
  assert.deepEqual(collectionView(c, 'rebajas')!.products.map(x => x.slug), ['fixed', 'sale']);
});

test('0004 migration: sale columns with sane limits, order flags, re-runnable', async () => {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; grant usage on schema public to anon;`);
  for (const f of ['0001_initial_schema', '0002_storefront', '0003_orders', '0004_admin', '0004_admin', '0005_variant_source', '0005_variant_source', '0006_launch', '0006_launch']) {
    await db.exec(readFileSync(new URL(`../supabase/migrations/${f}.sql`, import.meta.url), 'utf8'));
  }
  await db.exec(`insert into products(style_code, color, category, slug) values ('A','Azul','Shirt','a')`);
  await db.exec(`update products set sale_percent = 30`);
  await assert.rejects(db.exec(`update products set sale_percent = 120`), /check/i);
  await assert.rejects(db.exec(`update products set sale_price = 50`), /check/i, 'not both kinds at once');
  await db.exec(`update products set sale_percent = null, sale_price = 50`);
  await db.exec(`select ifx_entered_at, delivered_at from orders`);
  await db.exec(`select source_style, item_number from variants`);
  await db.exec(`select tax from orders`);
  // 0006: with the store open (preview off), the public key reads drafts too, never hidden products
  await db.exec(`update store_settings set catalog_preview = false; insert into products(style_code, color, category, slug, status) values ('B','Azul','Shirt','b','hidden')`);
  await db.exec('grant select on all tables in schema public to anon; set role anon');
  assert.deepEqual((await db.query<{ slug: string }>('select slug from products order by slug')).rows.map(r => r.slug), ['a']);
  await db.exec('reset role');
  await db.close();
});

test('promo codes: % after the shirts promo, capped, minimum purchase, optionally not on sale items; ITBMS after', async () => {
  const { priceCart } = await import('../src/lib/checkout');
  const p = (id: string, category: string, extra = {}) => ({ id, style_code: 'S-' + id, color: 'Blu', category, slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status: 'draft', featured: false, ...extra });
  const v = (product_id: string, price: number) => ({ product_id, size: '50', size_sort: 1, price, stock_online: 5, stock_by_bodega: {}, ifx_created_at: null });
  const c = buildCatalog({
    preview: false,
    products: [p('jacket', 'Blazer'), p('sale', 'Trousers', { sale_percent: 50 })],
    variants: [v('jacket', 200), v('sale', 100)],
    images: ['jacket', 'sale'].map(id => ({ product_id: id, url: `https://x/${id}.jpg`, position: 0, alt_es: null })),
  }, 'supabase');
  const code = { code: 'DJ10', percent: 10, maxDiscount: null, minSubtotal: null, includeSaleItems: true };
  const a = priceCart(c, [{ slug: 'jacket', size: '50', qty: 1 }], 'pickup', code);
  assert.deepEqual([a.code, a.codeDiscount, a.tax, a.total], ['DJ10', 20, 12.6, 192.6]);
  assert.equal(priceCart(c, [{ slug: 'jacket', size: '50', qty: 1 }], 'pickup', { ...code, maxDiscount: 15 }).codeDiscount, 15, 'capped');
  const min = priceCart(c, [{ slug: 'jacket', size: '50', qty: 1 }], 'pickup', { ...code, minSubtotal: 250 });
  assert.deepEqual([min.code, min.codeDiscount], [null, 0]);
  assert.match(min.codeError!, /desde \$250\.00/);
  const noSale = priceCart(c, [{ slug: 'jacket', size: '50', qty: 1 }, { slug: 'sale', size: '50', qty: 1 }], 'pickup', { ...code, includeSaleItems: false });
  assert.equal(noSale.codeDiscount, 20, 'sale trousers ($50) excluded');
});

test('sections edited by hand: removed products go, added ones come first; home carousels too', async () => {
  const { collectionView, homeSelections } = await import('../src/lib/catalog');
  const p = (id: string, category: string) => ({ id, style_code: 'S-' + id, color: 'Blu', category, slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status: 'draft', featured: false });
  const ids = ['s1', 's2', 'polo', 'tie'];
  const c = buildCatalog({
    preview: false,
    products: [p('s1', 'Shirt'), p('s2', 'Shirt'), p('polo', 'Polo'), p('tie', 'Tie')],
    variants: ids.map(id => ({ product_id: id, size: '40', size_sort: 1, price: 50, stock_online: 2, stock_by_bodega: {}, ifx_created_at: null })),
    images: ids.map(id => ({ product_id: id, url: `https://x/${id}.jpg`, position: 0, alt_es: null })),
    overrides: [
      { section: 'camisas', product_slug: 's2', mode: 'remove' },
      { section: 'camisas', product_slug: 'polo', mode: 'add' },
      { section: 'inicio-seleccion', product_slug: 'tie', mode: 'add' },
    ],
  }, 'supabase');
  assert.deepEqual(collectionView(c, 'camisas')!.products.map(x => x.slug), ['polo', 's1']);
  assert.equal(homeSelections(c).essentials[0].slug, 'tie');
});

test('0007 migration: promo codes private, uses counter, section overrides readable, re-runnable', async () => {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; grant usage on schema public to anon;`);
  for (const f of ['0001_initial_schema', '0002_storefront', '0003_orders', '0004_admin', '0005_variant_source', '0006_launch', '0007_codes_sections', '0007_codes_sections']) {
    await db.exec(readFileSync(new URL(`../supabase/migrations/${f}.sql`, import.meta.url), 'utf8'));
  }
  await db.exec(`insert into promo_codes(code, percent) values ('DJ10', 10)`);
  await assert.rejects(db.exec(`insert into promo_codes(code, percent) values ('dj20', 20)`), /check/i, 'codes are uppercase');
  await db.exec(`select use_promo_code('dj10'); select use_promo_code('DJ10')`);
  assert.equal((await db.query<{ uses: number }>(`select uses from promo_codes`)).rows[0].uses, 2);
  await db.exec(`insert into section_overrides(section, product_slug, mode) values ('camisas', 'x', 'add'); select promo_code, code_discount from orders`);
  await db.exec('set role anon');
  assert.equal((await db.query('select * from section_overrides')).rows.length, 1);
  await assert.rejects(db.query('select * from promo_codes'), /permission denied/i);
  await db.close();
});

test('photo grid: one card per model; filters pick the colours a click selects', async () => {
  const { DEFAULT_FILTER, filterModels, hideLabels, toModels, arrivalMonths } = await import('../src/lib/admin/grid');
  const chino = (color: string, extra: Partial<AdminProduct> = {}) => row('CPEP01-2600', color, 5, {
    category: 'Trousers', name: `Pantalón chino ${color.toLowerCase()}`, image: 'https://x/1.jpg', regular: 59.99, price: 59.99, createdAt: '2026-03-10T00:00:00Z', ...extra,
  });
  const rows = [
    chino('Azul'), chino('Negro', { price: 41.99, salePercent: 30 }),
    chino('Verde', { status: 'hidden', hiddenLabel: 'PV 2026 retirado' }),
    chino('Crema', { stock: 0 }),
    row('YUOM48-1401', 'Blu', 9, { colorLabel: 'Azul', category: 'Knitwear', name: 'Polo de punto azul', image: 'https://x/2.jpg', createdAt: '2026-11-02T00:00:00Z' }),
  ];
  const models = toModels(rows);
  assert.deepEqual(models.map(m => [m.style, m.name, m.colours.length]), [['CPEP01-2600', 'Pantalón chino', 4], ['YUOM48-1401', 'Polo de punto', 1]]);

  const ids = (f: Partial<typeof DEFAULT_FILTER>) => filterModels(models, { ...DEFAULT_FILTER, ...f }).map(m => `${m.style}:${m.shown.map(c => c.colorLabel).join('+')}`);
  assert.deepEqual(ids({}), ['YUOM48-1401:Azul', 'CPEP01-2600:Azul+Negro'], 'on the website: newest first; hidden and sold-out colours left out');
  assert.deepEqual(ids({ saleOnly: true }), ['CPEP01-2600:Negro'], 'only the colour on sale');
  assert.deepEqual(ids({ view: 'hidden' }), ['CPEP01-2600:Verde']);
  assert.deepEqual(ids({ view: 'all', label: 'PV 2026 retirado' }), ['CPEP01-2600:Verde']);
  assert.deepEqual(ids({ view: 'all', soldOut: true, category: 'Trousers' }), ['CPEP01-2600:Azul+Negro+Verde+Crema']);
  assert.deepEqual(ids({ until: '2026-06' }), ['CPEP01-2600:Azul+Negro'], 'arrived in June 2026 or before');
  assert.deepEqual(ids({ q: 'polo' }), ['YUOM48-1401:Azul']);
  assert.deepEqual(ids({ sort: 'old' }), ['CPEP01-2600:Azul+Negro', 'YUOM48-1401:Azul']);
  assert.deepEqual(hideLabels(models), [['PV 2026 retirado', 1]]);
  assert.deepEqual(arrivalMonths(models), ['2026-11', '2026-03']);
});
