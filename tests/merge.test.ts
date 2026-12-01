import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STYLE_ALIASES, sellOrderOf } from '../src/config/sync';
import { allocate, picksLabel } from '../src/lib/allocate';
import { buildCatalog, type CatalogRows } from '../src/lib/catalog';
import { priceCart } from '../src/lib/checkout';
import { dedupe } from '../src/lib/interfuerza/mapping';
import type { MappedVariant } from '../src/lib/interfuerza/types';

test('merged groups: aliases derived from the sell order; tuxedo shown as CONA14-R320', () => {
  assert.equal(STYLE_ALIASES['CONG80-R300'], 'CONG86-R330');
  assert.equal(STYLE_ALIASES['CONG80-R330'], 'CONG86-R330');
  assert.equal(STYLE_ALIASES['CONP02-R330'], 'CONP02-R300');
  assert.equal(STYLE_ALIASES['CONA14-R300'], 'CONA14-R320');
  assert.equal(STYLE_ALIASES['CONG86-R330'], undefined);
  assert.deepEqual(sellOrderOf('CONG86-R330'), ['CONG80-R300', 'CONG80-R330', 'CONG86-R330']);
  assert.deepEqual(sellOrderOf('CONA14-R320'), ['CONA14-R300', 'CONA14-R320']);
  assert.deepEqual(sellOrderOf('XUOM48-1428'), ['XUOM48-1428']);
});

test('sync: different codes of a merged product stay separate rows; true duplicates still merge', () => {
  const v = (ifxId: string, sourceStyle: string, stock: number): MappedVariant => ({
    ifxId, styleCode: 'CONG86-R330', sourceStyle, itemNumber: `${sourceStyle}-JTEBLU50`, color: 'Blu', category: 'Modular Jacket', rawCategory: '',
    size: '50', sizeSort: 50, name: '', price: 134.99, stockTotal: stock, stockByBodega: { B: stock }, stockAllowed: stock, stockOnline: stock, updated: '', createdAt: null,
  });
  const r = dedupe([v('1', 'CONG80-R300', 1), v('2', 'CONG86-R330', 2), v('3', 'CONG86-R330', 1)]);
  const by = Object.fromEntries(r.variants.map(x => [x.sourceStyle, x.stockOnline]));
  assert.deepEqual(by, { 'CONG80-R300': 1, 'CONG86-R330': 3 });
});

const rows = (): CatalogRows => {
  const v = (source: string | null, size: string, stock: number) => ({
    product_id: 'j', size, size_sort: Number(size), price: 134.99, stock_online: stock, stock_by_bodega: {}, ifx_created_at: null,
    source_style: source, item_number: source ? `${source}-JTEBLU${size}` : null,
  });
  return {
    preview: true,
    products: [{ id: 'j', style_code: 'CONG86-R330', color: 'Blu', category: 'Modular Jacket', slug: 'j', name_es: null, description_es: null, composition: null, care: null, fit: null, status: 'draft', featured: false }],
    variants: [v('CONG86-R330', '50', 2), v('CONG80-R330', '50', 1), v('CONG80-R300', '50', 1), v('CONG86-R330', '52', 0), v('CONG80-R330', '52', 0), v('CONG86-R330', '54', 1)],
    images: [{ product_id: 'j', url: 'https://x/j.jpg', position: 0, alt_es: null }],
  };
};

test('site: one entry per size with all codes added up, oldest code first', () => {
  const p = buildCatalog(rows(), 'supabase').products[0];
  assert.deepEqual(p.sizes.map(s => [s.size, s.units, s.inStock]), [['50', 4, true], ['52', 0, false], ['54', 1, true]]);
  assert.deepEqual(p.sizes[0].refs.map(r => [r.ref, r.stock]), [['CONG80-R300', 1], ['CONG80-R330', 1], ['CONG86-R330', 2]]);
});

test('orders take the oldest code first and split when needed', () => {
  const refs = [{ ref: 'CONG80-R300', item: 'a', stock: 1 }, { ref: 'CONG80-R330', item: 'b', stock: 0 }, { ref: 'CONG86-R330', item: 'c', stock: 2 }];
  assert.deepEqual(allocate(refs, 1).picks, [{ ref: 'CONG80-R300', item: 'a', qty: 1 }]);
  const two = allocate(refs, 2);
  assert.equal(picksLabel(two.picks), 'CONG80-R300 ×1 + CONG86-R330 ×1');
  assert.equal(allocate(refs, 4).short, 1);

  const c = buildCatalog(rows(), 'supabase');
  const q = priceCart(c, [{ slug: 'j', size: '50', qty: 2 }], 'pickup');
  assert.deepEqual(q.errors, []);
  assert.deepEqual(q.items[0].pick?.map(p => [p.ref, p.qty, p.item]), [['CONG80-R300', 1, 'CONG80-R300-JTEBLU50'], ['CONG80-R330', 1, 'CONG80-R330-JTEBLU50']]);
  assert.match(priceCart(c, [{ slug: 'j', size: '54', qty: 2 }], 'pickup').errors[0], /solo queda 1 unidad/);
});

test('before the next sync / migration (no source code on rows): sizes still merge, sold as the shown code', () => {
  const r = rows();
  r.variants = r.variants.map(v => ({ ...v, source_style: null, item_number: null }));
  const p = buildCatalog(r, 'supabase').products[0];
  assert.deepEqual(p.sizes.map(s => s.size), ['50', '52', '54'], 'no duplicate sizes');
  assert.deepEqual(p.sizes[0].refs, [{ ref: 'CONG86-R330', item: null, stock: 4 }]);
});
