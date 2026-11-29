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
    ifxId: '1001', styleCode: 'XUOM48-1428', color: 'Azul', category: 'Shirt', rawCategory: 'SHIRT',
    size: 'L', sizeSort: 10_004, name: 'CAMISA LINO', price: 89,
    stockTotal: 5, stockByBodega: { 'Tienda Multiplaza': 2, Bodega: 3 }, stockOnline: 5,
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

test('dedupe: repeats by id, then style|colour|size keeps the lowest id', () => {
  const v = (ifxId: string, size: string, stockTotal = 1): MappedVariant => {
    const r = mapVariant(item({ id: ifxId, size }), rules());
    assert.ok(r.ok);
    return { ...r.variant, stockTotal };
  };
  const res = dedupe([v('20', 'L', 1), v('20', 'L', 99), v('5', 'L', 7), v('30', 'M')]);
  assert.equal(res.repeatedIds, 1);
  assert.equal(res.keyCollisions.length, 1);
  assert.deepEqual(res.variants.map(x => [x.ifxId, x.size, x.stockTotal]).sort(), [['30', 'M', 1], ['5', 'L', 7]]);
});
