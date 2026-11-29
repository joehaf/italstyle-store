import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_CATEGORIES, EXCLUDED_KEYWORDS } from '../src/config/sync';
import { mapVariant } from '../src/lib/interfuerza/mapping';
import type { MappedVariant } from '../src/lib/interfuerza/types';
import {
  abortStaleRuns, finishRun, lastSuccessfulVariantCount, panamaDayStartUtc, startRun,
  todaysFullRunOk, writeVariants, zeroMissing,
} from '../src/lib/sync/db';
import { FakeDb } from './fakeSupabase';
import { item } from './fixtures';

const rules = { allowedCategories: ALLOWED_CATEGORIES, excludedKeywords: EXCLUDED_KEYWORDS, excludedStylePrefixes: [], allowedBodegas: null, buffer: 0 };
const v = (...args: Parameters<typeof item>): MappedVariant => {
  const r = mapVariant(item(...args), rules);
  assert.ok(r.ok);
  return r.variant;
};

test('full sync creates draft products + variants; re-run never touches editorial fields', async () => {
  const fake = new FakeDb();
  const db = fake.client();
  const t1 = '2026-12-01T11:00:00.000Z';
  const s1 = await writeVariants(db, [
    v({ id: '1', size: 'M' }), v({ id: '2', size: 'L' }),
    v({ id: '3', color: 'BLANCO', size: 'M' }),
  ], 'full', t1);
  assert.deepEqual(s1, { createdProducts: 2, createdVariants: 3, updatedVariants: 0, skippedNew: 0 });
  assert.equal(fake.tables.products.length, 2);
  assert.ok(fake.tables.products.every(p => p.status === 'draft'));
  assert.deepEqual(fake.tables.products.map(p => p.slug).sort(), ['shirt-azul-xuom48-1428', 'shirt-blanco-xuom48-1428']);

  // You edit a product and publish it
  const azul = fake.tables.products.find(p => p.color === 'Azul')!;
  Object.assign(azul, { name_es: 'Camisa de lino azul', description_es: 'Hecha en Italia', status: 'published', featured: true, category: 'Shirt' });
  const before = structuredClone(azul);

  // Next day InterFuerza says the category changed and the price moved
  const t2 = '2026-12-02T11:00:00.000Z';
  const s2 = await writeVariants(db, [v({ id: '1', size: 'M', cat: 'POLO', precio: 99, stock: [['Bodega', 1]] }), v({ id: '2', size: 'L' }), v({ id: '3', color: 'BLANCO', size: 'M' })], 'full', t2);
  assert.deepEqual(s2, { createdProducts: 0, createdVariants: 0, updatedVariants: 3, skippedNew: 0 });
  assert.deepEqual(fake.tables.products.find(p => p.id === azul.id), before, 'product row must be untouched');
  const v1 = fake.tables.variants.find(x => x.ifx_id === '1')!;
  assert.equal(v1.price, 99);
  assert.equal(v1.stock_total, 1);
  assert.deepEqual(v1.stock_by_bodega, { Bodega: 1 });
  assert.equal(v1.last_seen_at, t2);
});

test('stock sync only updates existing variants and never creates products', async () => {
  const fake = new FakeDb();
  const db = fake.client();
  await writeVariants(db, [v({ id: '1' })], 'full', '2026-12-01T11:00:00.000Z');
  const s = await writeVariants(db, [v({ id: '1', stock: [['Bodega', 9]] }), v({ id: '2', marca: 'NEW-1' })], 'stock', '2026-12-01T15:00:00.000Z');
  assert.deepEqual(s, { createdProducts: 0, createdVariants: 0, updatedVariants: 1, skippedNew: 1 });
  assert.equal(fake.tables.products.length, 1);
  assert.equal(fake.tables.variants.length, 1);
  assert.equal(fake.tables.variants[0].stock_total, 9);
});

test('missing variants go to stock 0, are never deleted, and come back on restock', async () => {
  const fake = new FakeDb();
  const db = fake.client();
  await writeVariants(db, [v({ id: '1', size: 'M' }), v({ id: '2', size: 'L' })], 'full', '2026-12-01T11:00:00.000Z');
  const t2 = '2026-12-02T11:00:00.000Z';
  await writeVariants(db, [v({ id: '1', size: 'M' })], 'full', t2);
  assert.equal(await zeroMissing(db, t2), 1);
  assert.equal(fake.tables.variants.length, 2);
  const gone = fake.tables.variants.find(x => x.ifx_id === '2')!;
  assert.deepEqual([gone.stock_total, gone.stock_online, gone.stock_by_bodega], [0, 0, {}]);
  // Already zero → not counted again
  assert.equal(await zeroMissing(db, t2), 0);
  // Restock
  await writeVariants(db, [v({ id: '1', size: 'M' }), v({ id: '2', size: 'L' })], 'full', '2026-12-03T11:00:00.000Z');
  assert.equal(fake.tables.variants.find(x => x.ifx_id === '2')!.stock_total, 5);
});

test('slug collisions get a numeric suffix', async () => {
  const fake = new FakeDb();
  await writeVariants(fake.client(), [v({ id: '1', color: 'AZUL/MARINO' }), v({ id: '2', color: 'AZUL MARINO' })], 'full', '2026-12-01T11:00:00.000Z');
  assert.deepEqual(fake.tables.products.map(p => p.slug).sort(), ['shirt-azul-marino-xuom48-1428', 'shirt-azul-marino-xuom48-1428-2']);
});

test('sync_runs: last good count, retry check in Panama time, stale runs closed', async () => {
  const fake = new FakeDb();
  const db = fake.client();
  assert.equal(await lastSuccessfulVariantCount(db), null);

  const id = await startRun(db, 'full', '2026-12-01T11:02:00.000Z');
  await finishRun(db, id, 'ok', { variants_seen: 1200 });
  const id2 = await startRun(db, 'stock', '2026-12-01T15:00:00.000Z');
  await finishRun(db, id2, 'failed', { error: 'x' });
  assert.equal(await lastSuccessfulVariantCount(db), 1200);

  // 7 AM Panama on Dec 1 = 12:00 UTC → today's full run is ok
  assert.equal(await todaysFullRunOk(db, new Date('2026-12-01T12:00:00Z')), true);
  // 7 AM Panama on Dec 2 → no full run yet today
  assert.equal(await todaysFullRunOk(db, new Date('2026-12-02T12:00:00Z')), false);
  // 11 PM Panama Dec 1 = 04:00 UTC Dec 2 → still Panama's Dec 1
  assert.equal(panamaDayStartUtc(new Date('2026-12-02T04:00:00Z')), '2026-12-01T05:00:00.000Z');

  fake.insertRow('sync_runs', { kind: 'full', status: 'running', started_at: '2026-01-01T00:00:00.000Z' });
  await abortStaleRuns(db);
  assert.equal(fake.tables.sync_runs.at(-1)!.status, 'aborted');
});
