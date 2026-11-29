import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_CATEGORIES, EXCLUDED_KEYWORDS } from '../src/config/sync';
import { dedupe, mapVariant } from '../src/lib/interfuerza/mapping';
import { buildSummary, formatSummary } from '../src/lib/sync/summary';
import type { MappedVariant, SkippedItem } from '../src/lib/interfuerza/types';
import { item } from './fixtures';

test('dry-run summary: Marca/colour verdict, bodegas, skipped categories, Fixie estimate', () => {
  const raw = [
    item({ id: '1', marca: 'S1', color: 'AZUL', size: 'M' }),
    item({ id: '2', marca: 'S1', color: 'ROJO', size: 'M' }),
    item({ id: '3', marca: 'S2', color: 'AZUL', size: 'L', stock: [['En Transito', 4]] }),
    item({ id: '4', cat: 'COMBO' }),
    item({ id: '5', precio: 0 }),
  ];
  const rules = { allowedCategories: ALLOWED_CATEGORIES, excludedKeywords: EXCLUDED_KEYWORDS, excludedStylePrefixes: [], allowedBodegas: ['Tienda Multiplaza', 'Ghost'], buffer: 0 };
  const kept: MappedVariant[] = [];
  const skipped: SkippedItem[] = [];
  for (const r of raw.map(i => mapVariant(i, rules))) { if (r.ok) kept.push(r.variant); else { const { ok: _ok, ...it } = r; skipped.push(it); } }
  const s = buildSummary({
    walk: { totalPages: 120, reportedPages: 120, pagesFetched: 120, requests: 120, items: raw, emptyPages: [], firstPageKeys: ['products', 'count'], firstPageMeta: { count: 2990 }, bytesDecoded: 6_291_456, bytesWire: 6_291_456, contentEncodings: ['none'] },
    kept, dedupe: dedupe(kept), skipped, allowedBodegas: rules.allowedBodegas, buffer: 0, syncsPerDay: 1, elapsedMs: 1000, viaProxy: true, capped: false,
  });
  assert.equal(s.counts.variants, 3);
  assert.equal(s.counts.products, 3);
  assert.equal(s.counts.styles, 2);
  assert.equal(s.marcaColour.stylesWithSeveralColours, 1);
  assert.match(s.marcaColour.verdict, /does NOT include the colour/);
  assert.deepEqual(s.skippedByReason, { category_not_allowed: 1, price_zero: 1 });
  assert.deepEqual(s.skippedWithStock, { category_not_allowed: { items: 1, units: 5 }, price_zero: { items: 1, units: 5 } });
  assert.deepEqual(s.allowedBodegasNotFound, ['Ghost']);
  assert.equal(s.bodegas.find(b => b.name === 'En Transito')!.countsOnline, false);
  assert.equal(s.fixie.mbPerSync, 6);
  assert.equal(s.fixie.estimatedMbPerMonth, 180);
  const text = formatSummary(s, raw.slice(0, 2));
  assert.match(text, /Data per month\s+180 MB/);
  assert.match(text, /Combo/);
});
