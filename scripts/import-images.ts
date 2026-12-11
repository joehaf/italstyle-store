/**
 * Attach Dan John product photos AND Spanish descriptions (from their Shopify
 * export, data/danjohn-shopify.json) to store products, matched via InterFuerza.
 *
 *   npx tsx scripts/import-images.ts --dry-run    # report only, writes nothing
 *   npx tsx scripts/import-images.ts              # photos + descriptions
 *   npx tsx scripts/import-images.ts --no-photos  # descriptions only
 *   npx tsx scripts/import-images.ts --no-texts   # photos only
 *
 * Descriptions: only EMPTY description_es / composition / fit are filled, so
 * anything you've written yourself is never replaced. Italian sentences are
 * translated via data/translations-es.json; a product whose text has an
 * untranslated line gets composition/fit only, and the line is reported.
 *
 * Reads InterFuerza `products` once (inventory only, through Fixie) for
 * barcodes and item numbers. Only products with NO photos get photos: photos
 * you've added or reordered yourself are never touched. Photos are served
 * from Dan John's Shopify CDN at 1200px.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_PAGES, REQUEST_GAP_MS, canonicalStyle } from '../src/config/sync';
import { describe } from '../src/lib/images/describe';
import { spanishName, type TitleEntry } from '../src/lib/images/names';
import { djDescription, toPanama, type DjEs } from '../src/lib/images/dj-es';
import { buildIndex, matchProducts, sizedImageUrl, TIER_ORDER, type IfxVariantInfo, type ShopifyProduct, type Tier } from '../src/lib/images/match';
import { InterFuerzaClient } from '../src/lib/interfuerza/client';
import { coreOf, titleCase } from '../src/lib/interfuerza/mapping';
import { manualImages } from '../src/config/manual-images';
import { colorLabel, displayName } from '../src/lib/naming';
import { createDb, selectAll, touchCatalog } from '../src/lib/sync/db';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const noProxy = args.includes('--no-proxy');
const doPhotos = !args.includes('--no-photos');
const doTexts = !args.includes('--no-texts');
const maxArg = args.find(a => a.startsWith('--max-images='));
const MAX_IMAGES = maxArg ? Math.max(1, Number(maxArg.split('=')[1]) || 6) : 6;

const log = (m: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
for (const f of ['.env.local', '.env']) { try { process.loadEnvFile(f); } catch { /* none */ } }
function env(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) { console.error(`Missing env var ${name}.`); process.exit(2); }
  return v;
}

async function main() {
  const shop = (JSON.parse(readFileSync('data/danjohn-shopify.json', 'utf8')) as { products: ShopifyProduct[] }).products;
  const idx = buildIndex(shop);
  log(`Dan John export: ${shop.length} products, ${idx.byBarcode.size} barcodes.`);

  // 1. InterFuerza: barcode + item number per variant
  const client = new InterFuerzaClient({ token: env('INTERFUERZA_TOKEN'), proxyUrl: noProxy ? undefined : env('FIXIE_URL'), gapMs: REQUEST_GAP_MS, log });
  const walk = await client.walkAllPages(MAX_PAGES);
  const variants: IfxVariantInfo[] = [];
  for (const item of walk.items) {
    const c = coreOf(item);
    const rawStyle = String(c.Marca ?? '').trim();
    if (!rawStyle) continue;
    const style = canonicalStyle(rawStyle);
    const color = titleCase(String(c.Category_L2 ?? '').trim());
    variants.push({
      productKey: `${style}|${color}`, styleCode: rawStyle, color: String(c.Category_L2 ?? ''),
      size: String(c.Category_L3 ?? ''), itemNumber: String(c.Item_Number ?? ''), upc: String(c.UPC_Code ?? ''),
    });
  }
  const matches = matchProducts(variants, idx);
  log(`InterFuerza: ${walk.items.length} items → ${matches.size} style+colour combinations matched to Dan John photos.`);

  // 2. Store products, stock and existing photos
  const db = createDb(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  type P = { id: string; style_code: string; color: string; category: string; slug: string; name_es: string | null; description_es: string | null; composition: string | null; fit: string | null };
  const products = await selectAll<P>(db, 'products', 'id, style_code, color, category, slug, name_es, description_es, composition, fit');
  const stock = await selectAll<{ product_id: string; stock_online: number }>(db, 'variants', 'id, product_id, stock_online');
  const withImages = new Set((await selectAll<{ product_id: string }>(db, 'product_images', 'id, product_id')).map(r => r.product_id));
  const inStock = new Set(stock.filter(v => v.stock_online > 0).map(v => v.product_id));

  type Row = { slug: string; style: string; color: string; category: string; inStock: boolean; tier: Tier | null; handle: string | null; images: number; hasImages: boolean };
  const report: Row[] = products.map(p => {
    const m = matches.get(`${p.style_code}|${p.color}`);
    return {
      slug: p.slug, style: p.style_code, color: p.color, category: p.category, inStock: inStock.has(p.id),
      tier: m?.tier ?? null, handle: m?.product.handle ?? null, images: m ? Math.min(m.product.images.length, MAX_IMAGES) : 0,
      hasImages: withImages.has(p.id),
    };
  });

  const stocked = report.filter(r => r.inStock);
  const tierCount = (rows: Row[]) => Object.fromEntries(TIER_ORDER.map(t => [t, rows.filter(r => r.tier === t).length]));
  console.log('\n── Photo match ─────────────────────────────────────────────');
  console.log(`  Store products:          ${report.length} (${stocked.length} in stock)`);
  console.log(`  Matched, all:            ${report.filter(r => r.tier).length}  ${JSON.stringify(tierCount(report))}`);
  console.log(`  Matched, in stock:       ${stocked.filter(r => r.tier).length} of ${stocked.length}  ${JSON.stringify(tierCount(stocked))}`);
  console.log(`  Already have photos:     ${report.filter(r => r.hasImages).length} (left untouched)`);
  const unmatchedByCat = new Map<string, number>();
  for (const r of stocked.filter(r => !r.tier)) unmatchedByCat.set(r.category, (unmatchedByCat.get(r.category) ?? 0) + 1);
  console.log(`  In stock, no photo match: ${[...unmatchedByCat.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(', ')}`);
  console.log('\n  In-stock matches (first 40):');
  for (const r of stocked.filter(r => r.tier).slice(0, 40)) console.log(`    ${r.style} | ${r.color} | ${r.tier} → ${r.handle} (${r.images} photos)`);

  mkdirSync('tmp', { recursive: true });
  const file = join('tmp', `photo-match-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ summary: { products: report.length, inStock: stocked.length, matched: tierCount(report), matchedInStock: tierCount(stocked) }, rows: report }, null, 2));
  console.log(`\n  Full list: ${file}`);

  // Descriptions: build Spanish texts for matched products with empty fields
  const dict = JSON.parse(readFileSync('data/translations-es.json', 'utf8')) as Record<string, string>;
  const titles = JSON.parse(readFileSync('data/titles-es.json', 'utf8')) as Record<string, TitleEntry>;
  // Dan John's own Spanish (Spain) texts, adapted to Panama: fallback when ours can't be built.
  const djEs = (JSON.parse(readFileSync('data/danjohn-es.json', 'utf8')) as { products: Record<string, DjEs> }).products;
  let djNames = 0, djTexts = 0;
  const missingTitles = new Map<string, string>();
  const updates: Array<{ id: string; patch: Record<string, string> }> = [];
  const missing = new Map<string, number>();
  if (doTexts) {
    for (const p of products) {
      const m = matches.get(`${p.style_code}|${p.color}`);
      if (!m) continue;
      const patch: Record<string, string> = {};
      if (!p.name_es && m.product.title) {
        const n = spanishName(m.product.title, p.color, titles);
        if (n.name) patch.name_es = n.name;
        else if (djEs[m.product.handle]?.t) { patch.name_es = toPanama(djEs[m.product.handle].t); djNames++; }
        else missingTitles.set(n.template, m.product.title);
      }
      if (!m.product.body) { if (Object.keys(patch).length) updates.push({ id: p.id, patch }); continue; }
      const t = describe(m.product.body, dict);
      for (const l of t.missing) missing.set(l, (missing.get(l) ?? 0) + 1);
      if (!p.description_es && t.description) patch.description_es = t.description;
      if (!p.composition && t.composition) patch.composition = t.composition;
      const dj = djEs[m.product.handle]?.d ? djDescription(djEs[m.product.handle].d!) : null;
      if (dj && !p.description_es && !patch.description_es && dj.description) { patch.description_es = dj.description; djTexts++; }
      if (dj && !p.composition && !patch.composition && dj.composition) patch.composition = dj.composition;
      if (!p.fit && t.fit) patch.fit = t.fit;
      if (Object.keys(patch).length) updates.push({ id: p.id, patch });
    }
    const n = (k: string) => updates.filter(u => k in u.patch).length;
    console.log(`\n── Descriptions ─────────────────────────────────────────────`);
    console.log(`  To fill: name ${n('name_es')}, description ${n('description_es')}, composition ${n('composition')}, fit ${n('fit')} (empty fields only)`);
    console.log(`  From Dan John's Spanish (fallback): ${djNames} names, ${djTexts} descriptions`);
    console.log(`  Title templates still to translate: ${missingTitles.size}`);
    console.log('<<<MISSING_TITLES');
    console.log(JSON.stringify(Object.fromEntries([...missingTitles.entries()].sort())));
    console.log('MISSING_TITLES>>>');
    console.log(`  Italian lines still to translate: ${missing.size}`);
    console.log('<<<MISSING_LINES');
    console.log(JSON.stringify([...missing.keys()].sort()));
    console.log('MISSING_LINES>>>');
  }

  if (dryRun) { log('DRY RUN: nothing written.'); return; }

  if (doTexts) {
    for (let i = 0; i < updates.length; i += 10) {
      await Promise.all(updates.slice(i, i + 10).map(async u => {
        const { error } = await db.from('products').update(u.patch).eq('id', u.id);
        if (error) throw new Error(`update product ${u.id}: ${error.message}`);
      }));
    }
    log(`Filled texts on ${updates.length} products.`);
  }
  if (!doPhotos) return;

  // 3. Insert photos for matched products that have none
  const rows: Array<Record<string, unknown>> = [];
  for (const p of products) {
    if (withImages.has(p.id)) continue;
    if (manualImages(p.style_code, colorLabel(p.color))) continue;   // hand-picked photos (src/config/manual-images.ts)
    const m = matches.get(`${p.style_code}|${p.color}`);
    if (!m) continue;
    m.product.images.slice(0, MAX_IMAGES).forEach((url, i) => rows.push({
      product_id: p.id, url: sizedImageUrl(url), position: i, alt_es: displayName(p.category, p.color),
    }));
  }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from('product_images').insert(rows.slice(i, i + 500));
    if (error) throw new Error(`insert product_images: ${error.message}`);
  }
  log(`Added ${rows.length} photos to ${new Set(rows.map(r => r.product_id)).size} products.`);
  if (rows.length || (doTexts && updates.length)) await touchCatalog(db);   // the website re-downloads its catalog
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
