/**
 * Dry-run report: everything you need to check real InterFuerza data before
 * the first write, and to size the Fixie plan.
 */
import { productKey } from '../interfuerza/mapping';
import type { DedupeResult } from '../interfuerza/mapping';
import type { WalkResult } from '../interfuerza/client';
import type { IfxProduct, MappedVariant, SkippedItem } from '../interfuerza/types';

export interface SummaryInput {
  walk: WalkResult;
  kept: MappedVariant[];
  dedupe: DedupeResult;
  skipped: SkippedItem[];
  allowedBodegas: readonly string[] | null;
  buffer: number;
  syncsPerDay: number;
  elapsedMs: number;
  viaProxy: boolean;
  capped: boolean;
  /** Dry-run extras: one `warehouses` and one `products-eshop` request. */
  probes?: {
    warehouses: { ok: true; data: Record<string, unknown> } | { ok: false; error: string };
    eshop: { ok: true; data: Record<string, unknown> } | { ok: false; error: string };
  };
}

function summarizeProbes(probes: SummaryInput['probes']) {
  if (!probes) return null;
  const w = probes.warehouses;
  const warehouses = w.ok
    ? (Array.isArray(w.data.warehouses) ? w.data.warehouses as Array<Record<string, unknown>> : null) ??
      { unexpected: JSON.stringify(w.data).slice(0, 300) }
    : { error: w.error };
  const e = probes.eshop;
  let eshop: Record<string, unknown>;
  if (!e.ok) eshop = { error: e.error };
  else {
    const list = (e.data['products-eshop'] ?? e.data.products) as Array<Record<string, unknown>> | undefined;
    if (!Array.isArray(list)) eshop = { unexpected: JSON.stringify(e.data).slice(0, 300) };
    else {
      const core = (it: Record<string, unknown>) => (it.Producto ?? {}) as Record<string, unknown>;
      eshop = {
        count: e.data.count ?? null,
        onFirstPage: list.length,
        withImages: list.filter(it => Array.isArray(it.Images) && it.Images.length > 0).length,
        withEshopName: list.filter(it => core(it).Eshop_Name).length,
        withEshopDescription: list.filter(it => core(it).Eshop_Description).length,
        publicFlags: [...new Set(list.map(it => String(core(it).Public ?? 'null')))],
        matrix: [...new Set(list.map(it => String(core(it).Matrix ?? 'null')))],
        sample: list[0] ?? null,
      };
    }
  }
  return { warehouses, eshop };
}

function countBy<T>(items: T[], key: (t: T) => string): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function buildSummary(input: SummaryInput) {
  const { walk, kept, dedupe, skipped } = input;
  const variants = dedupe.variants;

  // ── Does Marca already contain the colour? ──
  const colorsPerMarca = new Map<string, Set<string>>();
  for (const v of variants) {
    const set = colorsPerMarca.get(v.styleCode) ?? new Set<string>();
    set.add(v.color);
    colorsPerMarca.set(v.styleCode, set);
  }
  const multiColor = [...colorsPerMarca.entries()].filter(([, s]) => s.size > 1);
  const styles = colorsPerMarca.size;
  const products = new Set(variants.map(productKey)).size;
  const multiShare = styles ? multiColor.length / styles : 0;
  const marcaVerdict = multiColor.length === 0
    ? 'Every Marca has exactly ONE colour, so Marca already identifies style+colour. A product page = one Marca.'
    : multiShare < 0.05
      ? `Almost every Marca has one colour (${multiColor.length} of ${styles} have several). Marca effectively includes the colour; check the exceptions below.`
      : `${multiColor.length} of ${styles} Marcas (${Math.round(multiShare * 100)}%) come in several colours, so Marca does NOT include the colour. A product page = Marca + colour.`;

  // ── Bodegas ──
  const bodegas = new Map<string, { variants: number; units: number }>();
  for (const v of variants) {
    for (const [name, units] of Object.entries(v.stockByBodega)) {
      const b = bodegas.get(name) ?? { variants: 0, units: 0 };
      b.variants++;
      b.units += units;
      bodegas.set(name, b);
    }
  }
  const allowedFolded = input.allowedBodegas?.map(b => b.trim().toUpperCase());
  const bodegaRows = [...bodegas.entries()].sort((a, b) => b[1].units - a[1].units).map(([name, b]) => ({
    name, variants: b.variants, units: b.units,
    countsOnline: !allowedFolded || allowedFolded.includes(name.trim().toUpperCase()),
  }));
  const unknownAllowed = (input.allowedBodegas ?? []).filter(a => !bodegas.has(a) &&
    ![...bodegas.keys()].some(k => k.trim().toUpperCase() === a.trim().toUpperCase()));

  // ── Categories ──
  const keptCategories = countBy(variants, v => v.category);
  const skippedCategories = countBy(skipped.filter(s => s.reason === 'category_not_allowed'), s => `${s.category}  (raw: "${s.rawCategory}")`);
  const rawToNormalized = countBy(kept, v => `${v.rawCategory} → ${v.category}`);

  const prices = variants.map(v => v.price).sort((a, b) => a - b);
  const pct = (p: number) => prices.length ? prices[Math.min(prices.length - 1, Math.floor(p * prices.length))] : 0;
  const reqPerSync = walk.requests;
  const mb = (b: number) => Math.round(b / 10_485.76) / 100;   // bytes → MB, 2 decimals

  return {
    generatedAt: new Date().toISOString(),
    fetch: {
      viaFixie: input.viaProxy,
      reportedPages: walk.reportedPages,
      pagesFetched: walk.pagesFetched,
      cappedByMaxPages: input.capped,
      requests: walk.requests,
      elapsedSeconds: Math.round(input.elapsedMs / 1000),
      emptyPages: walk.emptyPages,
      firstPageKeys: walk.firstPageKeys,
      firstPageMeta: walk.firstPageMeta,
    },
    counts: {
      rawItems: walk.items.length,
      skipped: skipped.length,
      mappedBeforeDedupe: kept.length,
      repeatedIdsRemoved: dedupe.repeatedIds,
      keyCollisions: dedupe.keyCollisions.length,
      variants: variants.length,
      products,
      styles,
      variantsWithOnlineStock: variants.filter(v => v.stockOnline > 0).length,
      unitsTotal: variants.reduce((s, v) => s + v.stockTotal, 0),
      unitsOnline: variants.reduce((s, v) => s + v.stockOnline, 0),
    },
    skippedByReason: Object.fromEntries(countBy(skipped, s => s.reason)),
    skippedWithStock: Object.fromEntries(countBy(skipped.filter(s => s.stock > 0), s => s.reason).map(([r, n]) =>
      [r, { items: n, units: skipped.filter(s => s.reason === r && s.stock > 0).reduce((a, s) => a + s.stock, 0) }])),
    skipExamples: Object.fromEntries([...new Set(skipped.map(s => s.reason))].map(r => [r,
      skipped.filter(s => s.reason === r).sort((a, b) => b.stock - a.stock).slice(0, 8)
        .map(s => `${s.styleCode || '(no Marca)'} | ${s.rawCategory || '(no category)'} | "${s.name}" | stock ${s.stock}${s.matched ? ` | matched "${s.matched}"` : ''}`)])),
    marcaColour: {
      verdict: marcaVerdict,
      stylesWithSeveralColours: multiColor.length,
      examples: multiColor.slice(0, 10).map(([marca, s]) => ({ marca, colours: [...s] })),
      sampleMarcas: [...colorsPerMarca.keys()].slice(0, 15),
    },
    bodegas: bodegaRows,
    allowedBodegasConfig: input.allowedBodegas ?? 'ALL (not configured yet)',
    allowedBodegasNotFound: unknownAllowed,
    buffer: input.buffer,
    categoriesKept: Object.fromEntries(keptCategories),
    categoriesSkipped: Object.fromEntries(skippedCategories),
    rawCategoryMapping: Object.fromEntries(rawToNormalized),
    sizes: Object.fromEntries(countBy(variants, v => v.size).slice(0, 40)),
    price: { min: prices[0] ?? 0, median: pct(0.5), p90: pct(0.9), max: prices.at(-1) ?? 0 },
    keyCollisionExamples: dedupe.keyCollisions.slice(0, 10),
    fixie: {
      httpRequestsPerSync: reqPerSync,
      syncsPerDay: input.syncsPerDay,
      mbPerSync: mb(walk.bytesWire ?? walk.bytesDecoded),
      mbIsCompressedUnknown: walk.bytesWire == null,
      mbDecoded: mb(walk.bytesDecoded),
      contentEncodings: walk.contentEncodings,
      estimatedMbPerMonth: Math.round(mb(walk.bytesWire ?? walk.bytesDecoded) * input.syncsPerDay * 30),
      note: input.capped
        ? 'Estimate is based on a capped walk (--max-pages). Run without it for the real number.'
        : 'Fixie counts HTTPS per connection (tunnel), not per page: with keep-alive a sync should use only a few. Data counts in full. Check the real numbers on the Fixie dashboard.',
    },
    sampleVariants: variants.slice(0, 12),
    probes: summarizeProbes(input.probes),
  };
}

export type Summary = ReturnType<typeof buildSummary>;

function table(rows: Array<[string, string | number]>, indent = '  '): string {
  const w = Math.max(0, ...rows.map(r => r[0].length));
  return rows.map(([k, v]) => `${indent}${k.padEnd(w)}  ${v}`).join('\n');
}

export function formatSummary(s: Summary, rawSamples: IfxProduct[]): string {
  const c = s.counts;
  const out: string[] = [];
  const h = (t: string) => out.push(`\n── ${t} ${'─'.repeat(Math.max(2, 70 - t.length))}`);

  h('Fetch');
  out.push(table([
    ['Via Fixie proxy', s.fetch.viaFixie ? 'yes' : 'NO (direct connection)'],
    ['Pages reported', s.fetch.reportedPages],
    ['Pages fetched', `${s.fetch.pagesFetched}${s.fetch.cappedByMaxPages ? '  (capped by --max-pages)' : ''}`],
    ['Requests', s.fetch.requests],
    ['Time', `${s.fetch.elapsedSeconds}s`],
    ['Page 1 meta', JSON.stringify(s.fetch.firstPageMeta)],
    ['Page 1 keys', s.fetch.firstPageKeys.join(', ')],
    ['Empty pages', s.fetch.emptyPages.length ? s.fetch.emptyPages.join(', ') : 'none'],
  ]));

  h('Counts');
  out.push(table([
    ['Raw items', c.rawItems],
    ['Skipped', c.skipped],
    ['Repeats removed (same id)', c.repeatedIdsRemoved],
    ['Key collisions (diff. id)', c.keyCollisions],
    ['Variants (sizes)', c.variants],
    ['Products (style+colour)', c.products],
    ['Styles (Marca)', c.styles],
    ['Variants with online stock', c.variantsWithOnlineStock],
    ['Units total / online', `${c.unitsTotal} / ${c.unitsOnline}`],
  ]));

  h('Skipped, by reason');
  out.push(Object.keys(s.skippedByReason).length
    ? table(Object.entries(s.skippedByReason).map(([r, n]) => {
        const w = (s.skippedWithStock as Record<string, { items: number; units: number }>)[r];
        return [r, `${n}${w ? `   (${w.items} of them have stock: ${w.units} units)` : ''}`];
      }))
    : '  none');
  for (const [r, ex] of Object.entries(s.skipExamples)) {
    out.push(`  e.g. ${r}:`);
    for (const line of ex) out.push(`      ${line}`);
  }

  h('Does Marca already contain the colour?');
  out.push(`  ${s.marcaColour.verdict}`);
  out.push(`  Sample Marcas: ${s.marcaColour.sampleMarcas.join(', ')}`);
  for (const e of s.marcaColour.examples) out.push(`    ${e.marca}: ${e.colours.join(', ')}`);

  h('Bodegas');
  out.push(table(s.bodegas.map(b => [b.name, `${b.units} units in ${b.variants} variants${b.countsOnline ? '' : '   (NOT sold online)'}`])));
  out.push(`  Allowed online: ${Array.isArray(s.allowedBodegasConfig) ? s.allowedBodegasConfig.join(', ') : s.allowedBodegasConfig}`);
  if (s.allowedBodegasNotFound.length) out.push(`  ⚠ Configured but not in the data: ${s.allowedBodegasNotFound.join(', ')}`);

  h('Categories kept');
  out.push(table(Object.entries(s.categoriesKept)));
  h('Categories skipped (not in ALLOWED_CATEGORIES)');
  out.push(Object.keys(s.categoriesSkipped).length ? table(Object.entries(s.categoriesSkipped)) : '  none');

  h('Sizes (top 40)');
  out.push(`  ${Object.entries(s.sizes).map(([k, v]) => `${k}:${v}`).join('  ')}`);
  h('Price');
  out.push(`  min ${s.price.min} · median ${s.price.median} · p90 ${s.price.p90} · max ${s.price.max}`);

  if (s.keyCollisionExamples.length) {
    h('Same style|colour|size under several InterFuerza ids (stock added together)');
    for (const k of s.keyCollisionExamples) out.push(`  ${k.key}: ${[k.kept, ...k.merged].map((id, i) => `${id} (${k.stock[i]})`).join(' + ')}`);
  }

  h('Sample variants');
  for (const v of s.sampleVariants) {
    out.push(`  ${v.styleCode} | ${v.color} | ${v.size} | ${v.category} | $${v.price} | total ${v.stockTotal}, online ${v.stockOnline} | ${JSON.stringify(v.stockByBodega)} | "${v.name}"`);
  }

  h('Raw InterFuerza items (first 2, as received)');
  for (const r of rawSamples) out.push(JSON.stringify(r, null, 2).split('\n').map(l => `  ${l}`).join('\n'));

  if (s.probes) {
    h('InterFuerza warehouses (action: warehouses)');
    const w = s.probes.warehouses;
    if (Array.isArray(w)) {
      for (const b of w) out.push(`  ${String(b.Nombre).padEnd(30)} status ${b.Status} · type ${b.Type} · POS ${b.Venta_POS} · Tienda ${b.Tienda}`);
    } else out.push(`  ${JSON.stringify(w)}`);

    h('InterFuerza Tienda Virtual (action: products-eshop, page 1)');
    const e = s.probes.eshop as Record<string, unknown>;
    if ('error' in e || 'unexpected' in e) out.push(`  ${JSON.stringify(e)}`);
    else {
      out.push(table([
        ['Total eshop products', String(e.count)],
        ['On page 1', String(e.onFirstPage)],
        ['… with photos', String(e.withImages)],
        ['… with eshop name / description', `${e.withEshopName} / ${e.withEshopDescription}`],
        ['Public flags seen', (e.publicFlags as string[]).join(', ')],
        ['Matrix flags seen', (e.matrix as string[]).join(', ')],
      ]));
      if (e.sample) out.push(JSON.stringify(e.sample, null, 2).split('\n').slice(0, 60).map(l => `  ${l}`).join('\n'));
    }
  }

  h('Fixie usage (Tricycle: 500 requests + 100 MB a month)');
  const f = s.fixie;
  out.push(table([
    ['HTTP requests (pages) per sync', f.httpRequestsPerSync],
    ['Data per sync', f.mbIsCompressedUnknown ? `compressed (${f.contentEncodings.join(', ')}): under ${f.mbDecoded} MB decoded` : `${f.mbPerSync} MB`],
    ['Syncs per day', f.syncsPerDay],
    ['≈ Data per month', f.mbIsCompressedUnknown ? `under ${Math.round(f.mbDecoded * f.syncsPerDay * 30)} MB` : `${f.estimatedMbPerMonth} MB`],
  ]));
  out.push(`  ${f.note}`);
  return out.join('\n');
}
