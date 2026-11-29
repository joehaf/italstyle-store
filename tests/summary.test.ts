import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_CATEGORIES, EXCLUDED_KEYWORDS } from '../src/config/sync';
import { dedupe, mapVariant } from '../src/lib/interfuerza/mapping';
import { buildSummary, formatSummary } from '../src/lib/sync/summary';
import type { MappedVariant, SkipReason } from '../src/lib/interfuerza/types';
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
  const skipped: Array<{ reason: SkipReason; category: string; rawCategory: string }> = [];
  for (const r of raw.map(i => mapVariant(i, rules))) r.ok ? kept.push(r.variant) : skipped.push(r);
  const s = buildSummary({
    walk: { totalPages: 120, reportedPages: 120, pagesFetched: 120, requests: 120, items: raw, emptyPages: [], firstPageKeys: ['products', 'count'], firstPageMeta: { count: 2990 } },
    kept, dedupe: dedupe(kept), skipped, allowedBodegas: rules.allowedBodegas, buffer: 0, syncsPerDay: 7, elapsedMs: 1000, viaProxy: true, capped: false,
  });
  assert.equal(s.counts.variants, 3);
  assert.equal(s.counts.products, 3);
  assert.equal(s.counts.styles, 2);
  assert.equal(s.marcaColour.stylesWithSeveralColours, 1);
  assert.match(s.marcaColour.verdict, /does NOT include the colour/);
  assert.deepEqual(s.skippedByReason, { category_not_allowed: 1, price_zero: 1 });
  assert.deepEqual(s.allowedBodegasNotFound, ['Ghost']);
  assert.equal(s.bodegas.find(b => b.name === 'En Transito')!.countsOnline, false);
  assert.equal(s.fixie.estimatedRequestsPerMonth, 120 * 7 * 30);
  const text = formatSummary(s, raw.slice(0, 2));
  assert.match(text, /Requests per month\s+25,200/);
  assert.match(text, /Combo/);
});
