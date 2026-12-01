import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_CATEGORIES, EXCLUDED_KEYWORDS } from '../src/config/sync';
import { dedupe, mapVariant, normalizeSize, sizeSort, slugify, type MapRules } from '../src/lib/interfuerza/mapping';
import type { IfxProduct, MappedVariant } from '../src/lib/interfuerza/types';
import { item } from './fixtures';

const rules = (over: Partial<MapRules> = {}): MapRules => ({
  allowedCategories: ALLOWED_CATEGORIES,
  excludedKeywords: EXCLUDED_KEYWORDS,
  excludedStylePrefixes: [],
  allowedBodegas: null,
  buffer: 0,
  ...over,
});

test('maps a normal item and keeps the per-bodega breakdown', () => {
  const r = mapVariant(item(), rules());
  assert.ok(r.ok);
  assert.deepEqual(r.variant, {
    ifxId: '1001', styleCode: 'XUOM48-1428', sourceStyle: 'XUOM48-1428', itemNumber: '', color: 'Azul', category: 'Shirt', rawCategory: 'SHIRT',
    size: 'L', sizeSort: 10_004, name: 'CAMISA LINO', price: 89,
    stockTotal: 5, stockByBodega: { 'Tienda Multiplaza': 2, Bodega: 3 }, stockAllowed: 5, stockOnline: 5, updated: '', createdAt: null,
  });
});

test('reads the documented WareHouse field, with Bodega/Warehouse/Instock fallbacks', () => {
  const raw = item({ stock: null });
  raw.InStock = [
    { WareHouse: 'Tienda Multiplaza', Available: '2.0000' },
    { Bodega: 'Bodega', InStock: '3.00' },
    { Warehouse: 'Otra', Instock: '1.00' },
  ];
  const r = mapVariant(raw, rules({ allowedBodegas: ['Tienda Multiplaza'] }));
  assert.ok(r.ok);
  assert.deepEqual(r.variant.stockByBodega, { 'Tienda Multiplaza': 2, Bodega: 3, Otra: 1 });
  assert.equal(r.variant.stockOnline, 2);
});

test('InStock is read from the item, not from inside Producto', () => {
  const raw = item({ stock: null });
  (raw.Producto as Record<string, unknown>).InStock = [{ Bodega: 'X', Available: 9 }];
  const r = mapVariant(raw, rules());
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.reason, 'no_stock_entry');
});

test('stock_online counts only allowed bodegas (case-insensitive) minus buffer', () => {
  const stock: Array<[string, number]> = [['Tienda Multiplaza', 4], ['Bodega', 3], ['En Transito', 10]];
  const a = mapVariant(item({ stock }), rules({ allowedBodegas: ['tienda multiplaza ', 'BODEGA'] }));
  assert.ok(a.ok);
  assert.equal(a.variant.stockTotal, 17);
  assert.equal(a.variant.stockOnline, 7);
  const b = mapVariant(item({ stock }), rules({ allowedBodegas: ['Tienda Multiplaza'], buffer: 10 }));
  assert.ok(b.ok);
  assert.equal(b.variant.stockOnline, 0);
});

test('price precedence: Precio_Venta → Precio → PriceLists[0]', () => {
  const raw = item();
  delete raw.Producto!.Precio_Venta;
  raw.PriceLists = [{ Precio: '45.5' }];
  const r = mapVariant(raw, rules());
  assert.ok(r.ok);
  assert.equal(r.variant.price, 45.5);
});

test('skips non-products with a reason', () => {
  const reason = (it: IfxProduct, over?: Partial<MapRules>) => { const r = mapVariant(it, rules(over)); return r.ok ? 'kept' : r.reason; };
  assert.equal(reason(item({ type: 'SERVICIO' })), 'service');
  assert.equal(reason(item({ precio: 0 })), 'price_zero');
  assert.equal(reason(item({ precio: 'abc' })), 'price_zero');
  assert.equal(reason(item({ stock: [] })), 'no_stock_entry');
  assert.equal(reason(item({ marca: '  ' })), 'no_marca');
  assert.equal(reason(item({ id: '' })), 'no_id');
  assert.equal(reason(item({ cat: 'SERVICIOS' })), 'excluded_keyword');
  assert.equal(reason(item({ cat: 'Combo' })), 'category_not_allowed');
  assert.equal(reason(item({ nombre: 'Arreglo de ruedo pantalón' })), 'excluded_keyword');
  assert.equal(reason(item({ nombre: 'TARJETA REGALO $50' })), 'excluded_keyword');
  assert.equal(reason(item({ nombre: 'Alteración' })), 'excluded_keyword');
  assert.equal(reason(item({ marca: 'SPRAY-123' }), { excludedStylePrefixes: ['spray'] }), 'excluded_style_prefix');
  // whole words only: "GIFT" must not match inside another word
  assert.equal(reason(item({ nombre: 'CAMISA GIFTED' })), 'kept');
});

test('categories go through normalizeCategory (plurals, casing)', () => {
  const r = mapVariant(item({ cat: 'blazers' }), rules());
  assert.ok(r.ok);
  assert.equal(r.variant.category, 'Blazer');
});

test('size normalization and ordering', () => {
  assert.equal(normalizeSize('3XL'), 'XXX');
  assert.equal(normalizeSize('xxxl'), 'XXX');
  const sizes = ['XXX', 'M', '48', 'S', '44', 'XL', '46', 'UNI', '9.5', '10'];
  const sorted = [...sizes].sort((a, b) => sizeSort(a) - sizeSort(b));
  assert.deepEqual(sorted, ['9.5', '10', '44', '46', '48', 'S', 'M', 'XL', 'XXX', 'UNI']);
});

test('slugify strips accents and symbols', () => {
  assert.equal(slugify('Shirt Azul/Marino XUOM48-1428'), 'shirt-azul-marino-xuom48-1428');
  assert.equal(slugify('Pantalón Ñandú'), 'pantalon-nandu');
});

test('Created (Panama local time) becomes an ISO timestamp', () => {
  const raw = item();
  raw.Producto!.Created = '2025-11-26 08:53:01';
  const r = mapVariant(raw, rules());
  assert.ok(r.ok);
  assert.equal(r.variant.createdAt, '2025-11-26T08:53:01-05:00');
});

test('price: first positive of Precio_Venta → Precio → any PriceLists entry', () => {
  const raw = item({ precio: '0.00' });
  raw.PriceLists = [{ Name: 'Mayorista', Precio: '0.00' }, { Name: 'Precio de Venta', Precio: '54.99' }];
  const r = mapVariant(raw, rules());
  assert.ok(r.ok);
  assert.equal(r.variant.price, 54.99);
});

test('skips carry name, Marca, stock and the matched keyword for the report', () => {
  const r = mapVariant(item({ nombre: 'Arreglo de ruedo', stock: [['BodegaMultiplaza', 2]] }), rules());
  assert.ok(!r.ok);
  assert.equal(r.reason, 'excluded_keyword');
  assert.equal(r.matched, 'ARREGLO');
  assert.equal(r.stock, 2);
  assert.equal(r.styleCode, 'XUOM48-1428');
});

test('dedupe: repeats by id dropped; same style|colour|size under different ids is MERGED', () => {
  const v = (ifxId: string, size: string, stock: number, price = 89, updated = ''): MappedVariant => {
    const r = mapVariant(item({ id: ifxId, size, precio: price, stock: [['BodegaMultiplaza', stock], ['Bodega Principal', 1]] }), rules());
    assert.ok(r.ok);
    return { ...r.variant, updated };
  };
  const res = dedupe([
    v('PRO139', 'L', 2, 50, '2025-01-01 00:00:00'),
    v('PRO139', 'L', 99),                               // same id again: ignored
    v('PRO1831', 'L', 3, 55, '2025-12-04 23:00:45'),    // newer duplicate record
    v('PRO2', 'M', 1),
  ]);
  assert.equal(res.repeatedIds, 1);
  assert.deepEqual(res.keyCollisions, [{ key: 'XUOM48-1428|Azul|L', kept: 'PRO139', merged: ['PRO1831'], stock: [3, 4] }]);
  const l = res.variants.find(x => x.size === 'L')!;
  assert.equal(l.ifxId, 'PRO139', 'lowest id in natural order (PRO139 < PRO1831)');
  assert.equal(l.price, 55, 'price of the most recently updated record');
  assert.deepEqual(l.stockByBodega, { BodegaMultiplaza: 5, 'Bodega Principal': 2 });
  assert.equal(l.stockTotal, 7);
  assert.equal(l.stockOnline, 7);
  assert.equal(res.variants.length, 2);
});
