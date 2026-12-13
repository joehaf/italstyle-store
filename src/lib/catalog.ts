import 'server-only';
import { cache } from 'react';
import { gunzipSync, gzipSync } from 'node:zlib';
import { unstable_cache } from 'next/cache';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { STORE } from '@/config/store';
import { FABRIC_ALIASES, STYLE_ALIASES, sellOrderOf } from '@/config/sync';
import type { BuyBoxProduct, Catalog, CardProduct, FullProduct, SizeOption, SuitRole } from './catalog-types';
import { buildDemoRows } from './demo-catalog';
import { CEREMONIA } from '@/config/ceremonia';
import { SEARCH_SYNONYMS } from '@/config/search';
import { percentOff, salePrice } from './sale';
import type { RefStock } from './allocate';
import { manualImages } from '@/config/manual-images';
import { CATEGORY_ES, CATEGORY_PLURAL_ES, COLLECTIONS, collectionOfCategory, colorHex, colorLabel, displayName, fixColorInName, type CollectionDef } from './naming';

// ─── Raw rows ───────────────────────────────────────────────────────────────

export interface ProductRow {
  id: string; style_code: string; color: string; category: string; slug: string;
  name_es: string | null; description_es: string | null; composition: string | null;
  care: string | null; fit: string | null; status: string; featured: boolean | null;
  sale_percent?: number | string | null; sale_price?: number | string | null;
}
export interface VariantRow {
  product_id: string; size: string; size_sort: number | null; price: number | string | null;
  stock_online: number; stock_by_bodega: Record<string, number> | null; ifx_created_at?: string | null;
  /** InterFuerza code of this row (merged products have several); null before migration 0005. */
  source_style?: string | null; item_number?: string | null;
}
export interface ImageRow { product_id: string; url: string; position: number | null; alt_es: string | null }
export interface OverrideRow { section: string; product_slug: string; mode: 'add' | 'remove' }
export interface CatalogRows { products: ProductRow[]; variants: VariantRow[]; images: ImageRow[]; preview: boolean; settingsMissing?: boolean; overrides?: OverrideRow[] }

// ─── Loading ────────────────────────────────────────────────────────────────

/** The storefront must never run with a secret key: it would bypass the RLS rules. */
function looksSecret(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length !== 3) return false;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString()).role === 'service_role';
  } catch { return false; }
}

/*
 * Supabase egress (free plan: 5.5 GB a month) is mostly this download, so:
 *  - it happens twice a day and after changes (see refreshWindow below); every
 *    request first reads the tiny store_settings row to notice changes;
 *  - lists get a light download: no long texts, two photos per product, the
 *    shop's stock only (not every warehouse), no hidden products, no row ids;
 *  - the product page loads its own texts and photos (productDetails), and the
 *    Google feeds the full download (getFullCatalog).
 */
const PRODUCT_COLS = 'id, style_code, color, category, slug, name_es, status, featured';
const PRODUCT_TEXT_COLS = 'description_es, composition, care, fit';
const IMAGE_COLS = 'product_id, url, position, alt_es';

function supabaseEnv(): { url: string; key: string } | { error: string } | null {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (looksSecret(key)) return { error: 'SUPABASE_ANON_KEY is a secret key. Use the publishable (anon) key.' };
  return { url, key };
}

let client: { key: string; db: SupabaseClient } | null = null;
function storefrontDb(url: string, key: string): SupabaseClient {
  if (client?.key !== url + key) client = { key: url + key, db: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
  return client.db;
}

interface Settings { preview: boolean; missing: boolean; stamp: string | null }

/** store_settings: preview flag and the "catalog changed" stamp (one tiny row). */
async function readSettings(db: SupabaseClient): Promise<Settings> {
  const { data, error } = await db.from('store_settings').select('catalog_preview, updated_at').eq('id', 1).maybeSingle();
  if (error) console.warn('[catalog] store_settings unreadable (migration 0002 not run?):', error.message);
  return { preview: error ? process.env.CATALOG_PREVIEW === '1' : !!data?.catalog_preview, missing: !!error, stamp: error ? null : (data?.updated_at as string | null) ?? null };
}

async function loadFromSupabase(db: SupabaseClient, settings: Settings, full: boolean): Promise<CatalogRows> {
  const all = async <T,>(table: string, cols: string, filter?: (q: any) => any): Promise<T[]> => {   // eslint-disable-line @typescript-eslint/no-explicit-any
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
      let q = db.from(table).select(cols);
      if (filter) q = filter(q);
      const { data, error } = await q.order('id').range(from, from + 999);
      if (error) throw new Error(`${table}: ${error.message}`);
      out.push(...(data as T[]));
      if (!data || data.length < 1000) return out;
    }
  };
  const productCols = full ? `${PRODUCT_COLS}, ${PRODUCT_TEXT_COLS}` : PRODUCT_COLS;
  const visible = full ? undefined : (q: any) => q.neq('status', 'hidden');   // eslint-disable-line @typescript-eslint/no-explicit-any
  const [products, images] = await Promise.all([
    // Sale columns arrive with migration 0004; until it runs, read without them.
    all<ProductRow>('products', `${productCols}, sale_percent, sale_price`, visible)
      .catch(e => (/sale_/.test(String(e)) ? all<ProductRow>('products', productCols, visible) : Promise.reject(e))),
    // Lists show the first two photos (photo + hover photo); the product page loads the rest.
    all<ImageRow>('product_images', IMAGE_COLS, full ? undefined : q => q.or('position.is.null,position.lte.1')),
  ]);
  // Only the shop's stock is needed ("Disponible en tienda"), not every warehouse.
  const bodega = STORE.store.bodega;
  const stockCols = full || !/^[A-Za-z0-9_]+$/.test(bodega) ? 'stock_by_bodega' : `at_store:stock_by_bodega->${bodega}`;
  const V = `product_id, size, size_sort, price, stock_online, ${stockCols}`;
  // Newest columns first; fall back while migrations 0005 / 0002 haven't run.
  let variants: VariantRow[] = [];
  for (const cols of [`${V}, ifx_created_at, source_style, item_number`, `${V}, ifx_created_at`, V]) {
    try { variants = await all<VariantRow>('variants', cols); break; }
    catch (e) { if (cols === V) throw e; }
  }
  if (stockCols !== 'stock_by_bodega') {
    variants = variants.map(v => {
      const { at_store: n, ...rest } = v as VariantRow & { at_store?: number | string | null };
      return { ...rest, stock_by_bodega: { [bodega]: Number(n ?? 0) || 0 } };
    });
  }
  // Hand-edited sections (migration 0007); none until it runs.
  const overrides = await all<OverrideRow>('section_overrides', 'id, section, product_slug, mode').catch(() => [] as OverrideRow[]);
  return { products, variants, images, preview: settings.preview, settingsMissing: settings.missing, overrides };
}

/*
 * When the website downloads the catalog from Supabase: twice a day, at 2 PM
 * and 9 PM Panama time (UTC-5 all year), plus right after a change (an admin
 * save, the inventory sync or the photo import moves store_settings.updated_at).
 *
 * The download is kept in Vercel's shared cache (all servers), keyed by the
 * current window and that stamp, so new servers start from it instead of
 * Supabase; each server also keeps it in memory. Kept compressed (~10× smaller):
 * Vercel counts cache reads and writes by size.
 */
export const REFRESH_HOURS_PANAMA = [14, 21];

/** The refresh window `now` falls in: the last 2 PM / 9 PM in Panama before it, e.g. "2026-12-13T14". */
export function refreshWindow(now = Date.now()): string {
  const local = new Date(now - 5 * 3_600_000);   // Panama clock, read through the UTC getters
  const hour = [...REFRESH_HOURS_PANAMA].sort((a, b) => b - a).find(h => local.getUTCHours() >= h);
  if (hour === undefined) local.setUTCDate(local.getUTCDate() - 1);   // before the first one: yesterday's last
  const h = hour ?? Math.max(...REFRESH_HOURS_PANAMA);
  return `${local.toISOString().slice(0, 10)}T${String(h).padStart(2, '0')}`;
}

type Packed = { rows: CatalogRows; download: 'light' | 'full' };
export const packRows = (v: Packed): string => gzipSync(JSON.stringify(v)).toString('base64');
export const unpackRows = (s: string): Packed => JSON.parse(gunzipSync(Buffer.from(s, 'base64')).toString());

/** Bump when CatalogRows changes shape, so old cache entries are never read. */
const CACHE_VERSION = 'rows-1';

/** The catalog rows for this window and stamp: from the shared cache, or Supabase (then cached). */
async function catalogRows(db: SupabaseClient, settings: Settings, full: boolean): Promise<Packed> {
  const fromSupabase = async (): Promise<Packed> => {
    if (full) return { rows: await loadFromSupabase(db, settings, true), download: 'full' };
    // The light download; should it ever fail, the full one (the long-standing shape) rather than an empty store.
    try { return { rows: await loadFromSupabase(db, settings, false), download: 'light' }; }
    catch (e) { console.error('[catalog] light load failed, using the full one:', e); return { rows: await loadFromSupabase(db, settings, true), download: 'full' }; }
  };
  let ran = false;
  try {
    const key = [CACHE_VERSION, full ? 'full' : 'light', refreshWindow(), settings.stamp ?? 'no-stamp', settings.preview ? 'preview' : 'open'];
    // The cache key includes the function's source text, which differs between the
    // pages' and the routes' bundles: a bound function's is always "[native code]",
    // so pages, feeds and API routes share one entry.
    const fill = (async () => { ran = true; return packRows(await fromSupabase()); }).bind(null);
    const packed = await unstable_cache(fill, ['catalog', ...key], { revalidate: false, tags: ['catalog'] })();
    return unpackRows(packed);
  } catch (e) {
    if (ran) throw e;   // Supabase failed: don't try it twice
    // No shared cache here (scripts, tests): straight from Supabase.
    if (process.env.NODE_ENV === 'production') console.warn('[catalog] shared cache unavailable:', String(e));
    return fromSupabase();
  }
}

/** The demo catalog (development without Supabase) is rebuilt every 2 minutes. */
const TTL_MS = 120_000;
let memo: { at: number; stamp: string | null; window: string; value: Catalog } | null = null;

async function load(): Promise<Catalog> {
  const env = supabaseEnv();
  let value: Catalog;
  let stamp: string | null = null;
  const win = refreshWindow();
  if (env && 'url' in env) {
    try {
      const db = storefrontDb(env.url, env.key);
      // Failed loads are retried after ~15 s.
      if (memo?.value.source === 'none' && Date.now() - memo.at < 15_000) return memo.value;
      const settings = await readSettings(db);
      stamp = settings.stamp;
      if (memo && memo.value.source !== 'none' && memo.window === win && memo.stamp === stamp) return memo.value;
      const { rows, download } = await catalogRows(db, settings, false);
      value = { ...buildCatalog(rows, 'supabase'), download };
    } catch (e) {
      console.error('[catalog]', e);
      value = { products: [], preview: false, source: 'none', error: String(e) };
    }
  } else if (env) {
    value = { products: [], preview: false, source: 'none', error: env.error };
  } else if (process.env.NODE_ENV !== 'production') {
    if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
    value = buildCatalog(buildDemoRows(), 'demo');
  } else {
    value = { products: [], preview: false, source: 'none', error: 'SUPABASE_URL / SUPABASE_ANON_KEY not set' };
  }
  memo = { at: Date.now(), stamp, window: win, value };
  return value;
}

export const getCatalog = cache(load);

/** The full catalog (all texts and photos), for the Google feeds only: shared cache, not kept in memory. */
export const getFullCatalog = cache(async (): Promise<Catalog> => {
  const env = supabaseEnv();
  if (!env || !('url' in env)) return getCatalog();
  const db = storefrontDb(env.url, env.key);
  return buildCatalog((await catalogRows(db, await readSettings(db), true)).rows, 'supabase');
});

/**
 * A product with its texts and all its photos, for its own page (the catalog
 * carries neither): two small queries by the product's id.
 */
export const productDetails = cache(async (p: FullProduct): Promise<FullProduct> => {
  const env = supabaseEnv();
  if (!env || !('url' in env) || !p.id) return p;
  const db = storefrontDb(env.url, env.key);
  const [texts, images] = await Promise.all([
    db.from('products').select(PRODUCT_TEXT_COLS).eq('id', p.id).maybeSingle(),
    db.from('product_images').select(IMAGE_COLS).eq('product_id', p.id).order('position'),
  ]);
  if (texts.error || images.error) { console.error('[catalog] details', texts.error ?? images.error); return p; }
  return withDetails(p, (texts.data ?? null) as Pick<ProductRow, 'description_es' | 'composition' | 'care' | 'fit'> | null, (images.data ?? []) as ImageRow[]);
});

/** Forget the cached catalog on this server (after an admin change). */
export function invalidateCatalog(): void { memo = null; }

/** A fresh catalog from the database, past this request's cache and the in-memory copy (admin: the "after" of a change). */
export async function reloadCatalog(): Promise<Catalog> { memo = null; return load(); }

// ─── Building ───────────────────────────────────────────────────────────────

const fold = (s: string) => s.trim().toUpperCase();

type Texts = Pick<ProductRow, 'description_es' | 'composition' | 'care' | 'fit'>;

/** Description, composition, care, fit: the imported texts, or the hand-written ones (config/manual-images.ts). */
function productTexts(manual: ReturnType<typeof manualImages>, replace: boolean, t: Partial<Texts> | null) {
  return {
    description: replace ? manual?.description ?? null : t?.description_es ?? manual?.description ?? null,
    composition: replace ? manual?.composition ?? null : t?.composition ?? manual?.composition ?? null,
    care: t?.care ?? null,
    fit: replace ? null : t?.fit ?? null,
  };
}

/** A catalog product completed with its texts and all its photos (its own page), same rules as buildCatalog. */
export function withDetails(p: FullProduct, t: Partial<Texts> | null, imgs: ImageRow[]): FullProduct {
  const manual = manualImages(p.styleCode, p.colorLabel);
  const replace = !!manual?.replace;
  const own = imgs.slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map(i => ({ url: i.url, alt: i.alt_es ?? '' }));
  const images = manual && (replace || !own.length) ? p.images : own.length ? own : p.images;
  return { ...p, images, ...productTexts(manual, replace, t) };
}

export function buildCatalog(rows: CatalogRows, source: Catalog['source']): Catalog {
  const variantsBy = new Map<string, VariantRow[]>();
  for (const v of rows.variants) {
    const list = variantsBy.get(v.product_id) ?? [];
    list.push(v);
    variantsBy.set(v.product_id, list);
  }
  const imagesBy = new Map<string, ImageRow[]>();
  for (const i of rows.images) {
    const list = imagesBy.get(i.product_id) ?? [];
    list.push(i);
    imagesBy.set(i.product_id, list);
  }
  const newSince = Date.now() - STORE.newForDays * 86_400_000;
  const storeBodega = fold(STORE.store.bodega);

  const built: FullProduct[] = [];
  const unlisted: FullProduct[] = [];
  const aliasPages: Array<{ slug: string; style: string; color: string }> = [];
  for (const p of rows.products) {
    const variants = (variantsBy.get(p.id) ?? []).slice()
      .sort((a, b) => (a.size_sort ?? 99_999) - (b.size_sort ?? 99_999) || a.size.localeCompare(b.size));
    let images = (imagesBy.get(p.id) ?? []).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    // Hand-added photos/texts (config/manual-images.ts): fill gaps, or replace a wrong import.
    const manual = manualImages(p.style_code, colorLabel(p.color));
    const replace = !!manual?.replace;
    if (manual && (replace || !images.length)) images = manual.images.map((url, position) => ({ product_id: p.id, url, position, alt_es: manual.alt }));
    const prices = variants.map(v => Number(v.price)).filter(n => Number.isFinite(n) && n > 0);
    const regular = prices.length ? Math.min(...prices) : 0;
    const price = regular > 0 ? salePrice(regular, p) : 0;

    // Shown automatically once it has a photo, unless hidden in /admin/productos.
    // Preview (store not yet public) also shows products without a photo.
    // A product that exists but has no photo isn't listed anywhere, yet its page
    // still answers (200, "Agotado") instead of a 404, for links Google already knows.
    // Hidden, never-priced or never-synced products stay 404.
    if (p.status === 'hidden' || price <= 0 || variants.length === 0) continue;
    const unlistedPage = !rows.preview && images.length === 0;
    // Merged into another style code (STYLE_ALIASES): the merged product is shown instead.
    const shownAs = STYLE_ALIASES[p.style_code.trim().toUpperCase()];
    if (shownAs) { aliasPages.push({ slug: p.slug, style: shownAs, color: p.color }); continue; }

    // One entry per size; merged codes (MERGED_STYLES) add up, each listed in sell order.
    const order = sellOrderOf(p.style_code).map(fold);
    const rank = (ref: string) => { const i = order.indexOf(fold(ref)); return i < 0 ? order.length : i; };
    const bySize = new Map<string, SizeOption>();
    for (const v of variants) {
      const s = bySize.get(v.size) ?? bySize.set(v.size, { size: v.size, inStock: false, atStore: false, units: 0, refs: [] }).get(v.size)!;
      const stock = Math.max(0, v.stock_online);
      s.units += stock;
      s.inStock = s.units > 0;
      s.atStore ||= Object.entries(v.stock_by_bodega ?? {}).some(([b, n]) => fold(b) === storeBodega && n > 0);
      const ref = v.source_style?.trim() || p.style_code;
      const known = s.refs.find(r => fold(r.ref) === fold(ref));
      if (known) known.stock += stock;
      else s.refs.push({ ref, item: v.item_number ?? null, stock } satisfies RefStock);
    }
    const sizes = [...bySize.values()];
    for (const s of sizes) s.refs.sort((a, b) => rank(a.ref) - rank(b.ref));
    const created = variants.map(v => v.ifx_created_at).filter((d): d is string => !!d).sort()[0] ?? null;
    if (unlistedPage) for (const s of sizes) s.inStock = false;   // nothing can be bought from it
    (unlistedPage ? unlisted : built).push({
      id: p.id,
      slug: p.slug,
      name: (replace && manual?.name) || fixColorInName(p.name_es?.trim() ?? '', p.color, p.category) || manual?.name || displayName(p.category, p.color),
      price,
      compareAt: price < regular ? regular : null,
      salePct: percentOff(regular, price),
      category: p.category,
      styleCode: p.style_code,
      colorLabel: colorLabel(p.color),
      hex: colorHex(p.color),
      sizes,
      inStock: sizes.some(s => s.inStock),
      isNew: !!created && Date.parse(created) >= newSince,
      image: images[0]?.url ?? null,
      image2: images[1]?.url ?? null,
      swatches: [],
      createdAt: created,
      featured: !!p.featured,
      units: variants.reduce((s, v) => s + Math.max(0, v.stock_online), 0),
      images: images.map(i => ({ url: i.url, alt: i.alt_es ?? '' })),
      ...productTexts(manual, replace, p),
      collectionSlug: null,
      collectionTitle: null,
      suitRole: null,
      suit: [],
    });
  }

  // Suits: modular jacket + trousers (+ waistcoat) of the same line, fabric and colour.
  const suits = new Map<string, FullProduct[]>();
  for (const p of built) {
    const k = p.inStock ? suitKey(p.styleCode, p.colorLabel, p.category) : null;
    if (!k) continue;
    const list = suits.get(k.key) ?? [];
    list.push(p);
    suits.set(k.key, list);
  }
  for (const members of suits.values()) {
    const roles = new Set(members.map(m => suitKey(m.styleCode, m.colorLabel, m.category)!.role));
    if (!roles.has('jacket') || !roles.has('pants')) continue;
    for (const m of members) {
      m.suitRole = suitKey(m.styleCode, m.colorLabel, m.category)!.role;
      // Only the OTHER pieces: a jacket suggests trousers and waistcoats, never another jacket.
      m.suit = members.filter(o => o !== m && suitKey(o.styleCode, o.colorLabel, o.category)!.role !== m.suitRole).map(o => ({
        slug: o.slug, name: o.name, price: o.price, image: o.image, styleCode: o.styleCode, sizes: o.sizes, onSale: !!o.compareAt,
        role: suitKey(o.styleCode, o.colorLabel, o.category)!.role,
      })).sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
    }
  }
  for (const p of built) {
    const coll = primaryCollection(p);
    p.collectionSlug = coll?.slug ?? null;
    p.collectionTitle = coll?.title ?? null;
  }

  // Colour swatches: same style code, colours that are visible and in stock (plus self).
  const byStyle = new Map<string, FullProduct[]>();
  for (const p of built) {
    const list = byStyle.get(p.styleCode) ?? [];
    list.push(p);
    byStyle.set(p.styleCode, list);
  }
  for (const p of built) {
    p.swatches = (byStyle.get(p.styleCode) ?? [])
      .filter(o => o.inStock || o.slug === p.slug)
      .map(o => ({ slug: o.slug, label: o.colorLabel, hex: o.hex, current: o.slug === p.slug, sizes: o.sizes.filter(s => s.inStock).map(s => s.size) }));
  }
  // Old pages of merged codes (e.g. CONA14-R300) send visitors to the merged product.
  const colorOf = new Map(rows.products.map(p => [p.slug, p.color]));
  const redirects: Record<string, string> = {};
  for (const a of aliasPages) {
    const to = built.find(b => fold(b.styleCode) === fold(a.style) && colorOf.get(b.slug) === a.color);
    if (to) redirects[a.slug] = to.slug;
  }
  const overrides: NonNullable<Catalog['overrides']> = {};
  for (const o of rows.overrides ?? []) {
    const s = overrides[o.section] ??= { add: [], remove: [] };
    s[o.mode === 'add' ? 'add' : 'remove'].push(o.product_slug);
  }
  for (const p of unlisted) {
    const coll = primaryCollection(p);
    p.collectionSlug = coll?.slug ?? null;
    p.collectionTitle = coll?.title ?? null;
  }
  return { products: built, unlisted, preview: rows.preview, source, rawProducts: rows.products.length, settingsMissing: !!rows.settingsMissing, redirects, overrides };
}

// ─── Suits & collections ────────────────────────────────────────────────────

const ROLE_ORDER: SuitRole[] = ['jacket', 'pants', 'vest'];
const ROLE_BY_LETTER: Record<string, SuitRole> = { G: 'jacket', P: 'pants', D: 'vest' };
const ROLE_CATEGORIES: Record<SuitRole, string[]> = {
  jacket: ['Modular Jacket', 'Blazer'],
  pants: ['Modular Pants', 'Trousers'],
  vest: ['Modular Vest', 'Modular Waistcoat', 'Vest'],
};
/** Modular pieces that move to Trajes when paired (and only then). */
const MODULAR = ['Modular Jacket', 'Modular Pants', 'Modular Vest', 'Modular Waistcoat'];

/**
 * Dan John codes: line (3 letters) + garment letter + number - fabric.
 * XUTG26-5035 (jacket) and XUTP02-5035 (trousers) in the same colour are one suit.
 */
export function suitKey(styleCode: string, colorLabel: string, category: string): { key: string; role: SuitRole } | null {
  const m = /^([A-Z]{3})([GPD])[A-Z0-9]*-([A-Z0-9]+)$/.exec(styleCode.trim().toUpperCase());
  if (!m) return null;
  const role = ROLE_BY_LETTER[m[2]];
  if (!ROLE_CATEGORIES[role].includes(category)) return null;
  const fabric = FABRIC_ALIASES[m[3]] ?? m[3];
  return { key: `${m[1]}|${fabric}|${colorLabel.toUpperCase()}`, role };
}

export function inCollection(def: CollectionDef, p: { category: string; suitRole: SuitRole | null }): boolean {
  if (def.slug === 'trajes') return def.categories.includes(p.category) || p.suitRole !== null;
  // Suit pieces live in Trajes; waistcoats also stay in Gilets (customers look for them there).
  if (MODULAR.includes(p.category) && p.suitRole && !(def.slug === 'gilets' && p.suitRole === 'vest')) return false;
  return def.categories.includes(p.category);
}

function primaryCollection(p: { category: string; suitRole: SuitRole | null }): CollectionDef | undefined {
  if (p.suitRole) return COLLECTIONS.find(c => c.slug === 'trajes');
  return COLLECTIONS.find(c => inCollection(c, p)) ?? collectionOfCategory(p.category);
}

const SUIT_CHIPS: Array<[string, string]> = [['suit', 'Trajes completos'], ['jacket', 'Sacos'], ['pants', 'Pantalones'], ['vest', 'Chalecos']];

// ─── Setup diagnosis ────────────────────────────────────────────────────────

/** null when products are showing; otherwise what to fix (Spanish, no keys or URLs). */
export function setupStatus(c: Catalog): string | null {
  if (c.products.length > 0) return null;
  if (c.source === 'none' && /not set/.test(c.error ?? '')) {
    return 'Faltan SUPABASE_URL y/o SUPABASE_ANON_KEY en Vercel (Settings → Environment Variables). Agrégalas y haz Redeploy.';
  }
  if (c.source === 'none' && /secret key/.test(c.error ?? '')) {
    return 'SUPABASE_ANON_KEY en Vercel es la clave secreta. Usa la clave publicable (sb_publishable_… o "anon") y haz Redeploy.';
  }
  if (c.source === 'none') {
    return `No se pudo leer Supabase: ${(c.error ?? '').replace(/https?:\/\/\S+/g, '[url]').slice(0, 300)}`;
  }
  if (c.settingsMissing) {
    return 'Falta ejecutar supabase/migrations/0002_storefront.sql en el SQL Editor de Supabase (sin ella, los productos en borrador no son visibles).';
  }
  if (c.rawProducts === 0) {
    return 'Supabase responde pero no devuelve productos. Revisa que SUPABASE_URL en Vercel sea el mismo proyecto donde escribe el sync.';
  }
  if (!c.preview) {
    return 'La vista previa está desactivada y no hay productos publicados con foto. Para verlos: update store_settings set catalog_preview = true where id = 1;';
  }
  return 'Hay productos pero ninguno cumple las reglas para mostrarse (precio o tallas).';
}

// ─── Queries ────────────────────────────────────────────────────────────────

/**
 * Strip what cards don't use (smaller pages, fewer Vercel ISR writes): editorial
 * fields, each size's stock details and each colour's sizes. The product page
 * keeps both (store availability, codes for the cart, greying out colours).
 */
export function toCard(p: FullProduct): CardProduct {
  const card = toBuyBox(p);
  return { ...card, sizes: card.sizes.map(s => ({ size: s.size, inStock: s.inStock })), swatches: card.swatches.map(({ sizes: _z, ...s }) => s) };
}
export function toBuyBox(p: FullProduct): BuyBoxProduct {
  const { id: _id, images: _i, description: _d, composition: _c, care: _ca, fit: _f, collectionSlug: _s, collectionTitle: _t, suit: _suit, ...card } = p;
  return card;
}

/** Lists show in-stock colours with a photo; photo-less colours stay reachable from the product page's swatches. */
const listable = (c: Catalog) => c.products.filter(p => p.inStock && !!p.image);
const newest = (a: FullProduct, b: FullProduct) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '');

export interface CollectionView {
  slug: string;
  title: string;
  crumb: { label: string; href: string } | null;
  products: FullProduct[];
  /** Sub-category chips: [category, label]. */
  categories: Array<[string, string]>;
  /** The default sort keeps this order (Trajes: jacket followed by its trousers). */
  keepOrder?: boolean;
}

/**
 * Trajes page order: each combination together, jacket → trousers → waistcoat,
 * so the pieces of one suit sit side by side. Jacket + trousers sets first
 * (they line up two by two in the grid), then sets with more pieces, then
 * complete suits / tuxedos. Within each, best stocked first.
 */
export function suitOrder(list: FullProduct[]): FullProduct[] {
  const groups = new Map<string, FullProduct[]>();
  for (const p of list) {
    const k = p.suitRole ? suitKey(p.styleCode, p.colorLabel, p.category)?.key : null;
    const key = k ? `set|${k}` : `one|${p.slug}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(p);
  }
  const score = (g: FullProduct[]) => g.reduce((s, p) => s + p.units, 0) + (g.some(p => p.featured) ? 1e6 : 0);
  const tier = (g: FullProduct[]) => (g.length === 2 ? 0 : g.length > 2 ? 1 : 2);
  return [...groups.values()]
    .map(g => g.slice().sort((a, b) => ROLE_ORDER.indexOf(a.suitRole ?? 'jacket') - ROLE_ORDER.indexOf(b.suitRole ?? 'jacket') || b.units - a.units))
    .sort((a, b) => tier(a) - tier(b) || score(b) - score(a))
    .flat();
}

const inStockSizes = (p: FullProduct) => p.sizes.filter(s => s.inStock).length;
/** "Destacados": featured first, then the most sizes in stock, then the most units. */
const byStock = (a: FullProduct, b: FullProduct) =>
  Number(b.featured) - Number(a.featured) || inStockSizes(b) - inStockSizes(a) || b.units - a.units;

/**
 * Default order of a category: best stocked first, with new arrivals mixed in
 * every other place, so they aren't buried under the basics that always have
 * more stock. Featured products stay on top.
 */
export function mixNew(list: FullProduct[]): FullProduct[] {
  const sorted = list.slice().sort(byStock);
  const fresh = sorted.filter(p => !p.featured && p.isNew);
  const rest = sorted.filter(p => !p.featured && !p.isNew);
  const out = sorted.filter(p => p.featured);
  while (fresh.length || rest.length) {
    if (rest.length) out.push(rest.shift()!);
    if (fresh.length) out.push(fresh.shift()!);
  }
  return out;
}

/**
 * Keep the pieces of a modular suit side by side (jacket → trousers → waistcoat)
 * in a list sorted some other way, e.g. newest first. Matching pieces missing
 * from the list are brought in from `pool`. A jacket + trousers pair starts on
 * an even place, so it sits on one row of the 2- and 4-column grids.
 */
export function keepSetsTogether(list: FullProduct[], pool: FullProduct[]): FullProduct[] {
  const keyOf = (p: FullProduct) => (p.suitRole ? suitKey(p.styleCode, p.colorLabel, p.category)?.key ?? null : null);
  const sets = new Map<string, FullProduct[]>();
  for (const p of [...list, ...pool]) {
    const k = keyOf(p);
    if (!k) continue;
    const g = sets.get(k) ?? sets.set(k, []).get(k)!;
    if (!g.some(x => x.slug === p.slug)) g.push(p);
  }
  const used = new Set<string>();
  const out: FullProduct[] = [];
  const queue = list.slice();
  while (queue.length) {
    const p = queue.shift()!;
    if (used.has(p.slug)) continue;
    const k = keyOf(p);
    const set = (k ? sets.get(k)! : [p]).filter(x => !used.has(x.slug))
      .sort((a, b) => ROLE_ORDER.indexOf(a.suitRole ?? 'jacket') - ROLE_ORDER.indexOf(b.suitRole ?? 'jacket'));
    if (set.length === 2 && out.length % 2 === 1) {
      const i = queue.findIndex(q => !used.has(q.slug) && !keyOf(q));
      if (i >= 0) { const [single] = queue.splice(i, 1); out.push(single); used.add(single.slug); }
    }
    for (const x of set) { out.push(x); used.add(x.slug); }
  }
  return out;
}

export const GROUP_TITLES: Record<string, string> = { ropa: 'Ropa', accesorios: 'Accesorios' };

/**
 * Apply the hand edits of a section (/admin/secciones): removed products go,
 * added ones (in stock, with a photo) come first.
 */
export function applyOverrides<T extends { slug: string }>(c: Catalog, section: string, list: T[], pool: T[]): T[] {
  const o = c.overrides?.[section];
  if (!o) return list;
  const removed = new Set(o.remove);
  const added = o.add.map(s => pool.find(p => p.slug === s)).filter((p): p is T => !!p && !removed.has(p.slug));
  const first = new Set(added.map(p => p.slug));
  return [...added, ...list.filter(p => !removed.has(p.slug) && !first.has(p.slug))];
}

/** Sections that can be edited by hand, for the admin. */
export const HOME_SECTIONS: Array<[string, string]> = [['inicio-seleccion', 'Inicio · Los imprescindibles'], ['inicio-nuevos', 'Inicio · Nuevos ingresos']];

export function collectionView(c: Catalog, slug: string): CollectionView | null {
  const v = baseCollectionView(c, slug);
  if (!v) return null;
  const pool = listable(c);
  const products = applyOverrides(c, slug, v.products, pool as typeof v.products);
  if (slug !== 'nuevos') return { ...v, products };
  // Hand edits shift places: line suit pairs up on grid rows again (only with what's left).
  return byCollectionChips({ ...v, products: keepSetsTogether(products, products) });
}

/**
 * Chips by collection (Camisas, Pantalones, Trajes…) for pages that mix every
 * category, e.g. Nuevos ingresos. Suit pieces go under Trajes, so a jacket and
 * its trousers stay together when filtered.
 */
function byCollectionChips(v: CollectionView): CollectionView {
  const products = v.products.map(p => ({ ...p, chip: primaryCollection(p)?.slug ?? 'otros' }));
  const chips: Array<[string, string]> = COLLECTIONS.filter(k => products.some(p => p.chip === k.slug)).map(k => [k.slug, k.title]);
  if (products.some(p => p.chip === 'otros')) chips.push(['otros', 'Otros']);
  return { ...v, products, categories: chips.length > 1 ? chips : [] };
}

function baseCollectionView(c: Catalog, slug: string): CollectionView | null {
  const items = listable(c);
  if (slug === 'todo') return { slug, title: 'Todo', crumb: null, products: mixNew(items), categories: [], keepOrder: true };
  if (slug === CEREMONIA.slug) {
    // Curated: tuxedos → shirt → bow ties → braces (src/config/ceremonia.ts)
    const products: FullProduct[] = [];
    for (const b of CEREMONIA.blocks) {
      const rank = (p: FullProduct) => { const i = b.colorOrder?.indexOf(p.colorLabel) ?? -1; return i < 0 ? 99 : i; };
      const hits = items.filter(p => b.match(p) && !products.includes(p)).sort((a, c) => rank(a) - rank(c) || c.units - a.units);
      products.push(...hits.map(p => ({ ...p, chip: b.key })));
    }
    const chips = CEREMONIA.blocks.filter(b => products.some(p => p.chip === b.key)).map(b => [b.key, b.label] as [string, string]);
    return { slug, title: CEREMONIA.title, crumb: null, products, categories: chips.length > 1 ? chips : [], keepOrder: true };
  }
  if (slug === 'rebajas') {
    const onSale = items.filter(p => p.compareAt).sort((a, b) => (b.salePct ?? 0) - (a.salePct ?? 0));
    return { slug, title: 'Rebajas', crumb: null, products: onSale, categories: [] };
  }
  if (slug === 'nuevos') {
    // Newest first, with the jacket and trousers of a modular suit side by side.
    const fresh = items.filter(p => p.isNew).sort(newest);
    const list = fresh.length ? fresh : items.slice().sort(newest).slice(0, 48);
    return { slug, title: 'Nuevos ingresos', crumb: null, products: keepSetsTogether(list, items), categories: [], keepOrder: true };
  }
  if (slug === 'ropa' || slug === 'accesorios') {
    const defs = COLLECTIONS.filter(k => k.group === slug);
    return { slug, title: GROUP_TITLES[slug], crumb: null, products: mixNew(items.filter(p => defs.some(d => inCollection(d, p)))), categories: [], keepOrder: true };
  }
  const def = COLLECTIONS.find(k => k.slug === slug);
  if (!def) return null;
  if (slug === 'trajes') {
    const products = suitOrder(items.filter(p => inCollection(def, p))).map(p => ({
      ...p, chip: p.category === 'Suit' ? 'suit' : p.suitRole ?? 'suit',
    }));
    const chips = SUIT_CHIPS.filter(([k]) => products.some(p => p.chip === k));
    return { slug, title: def.title, crumb: { label: 'Ropa', href: '/coleccion/ropa' }, products, categories: chips.length > 1 ? chips : [], keepOrder: true };
  }
  const products = mixNew(items.filter(p => inCollection(def, p)));
  const present = def.categories.filter(cat => products.some(p => p.category === cat));
  return {
    slug,
    title: def.title,
    crumb: { label: GROUP_TITLES[def.group], href: `/coleccion/${def.group}` },
    products,
    categories: present.length > 1 ? present.map(cat => [cat, CATEGORY_PLURAL_ES[cat] ?? cat]) : [],
    keepOrder: true,
  };
}

/** Every collection page: the menu's collections, the two groups and the special lists. */
export function collectionSlugs(c: Catalog): string[] {
  return [...activeCollections(c).map(k => k.slug), 'ropa', 'accesorios', 'todo', 'nuevos', 'rebajas', CEREMONIA.slug];
}

/**
 * Pages to rebuild after an admin change to some products, from the catalog
 * before and after it: their product pages and those of their other colours
 * (colour dots), the suit pieces that offer them, every collection list that
 * shows any of them, and home. Returns null when the menu changes too (a
 * collection emptied or filled): then every page needs rebuilding.
 */
export function pagesShowing(before: Catalog, after: Catalog, slugs: string[], styleCodes: string[]): string[] | null {
  const menu = (c: Catalog) => activeCollections(c).map(k => k.slug).join('|');
  if (menu(before) !== menu(after)) return null;
  const all = (c: Catalog) => [...c.products, ...(c.unlisted ?? [])];
  const codes = new Set(styleCodes.map(fold));
  const touched = new Set(slugs);
  for (const c of [before, after]) for (const p of all(c)) if (codes.has(fold(p.styleCode))) touched.add(p.slug);
  const pages = new Set<string>(['/', ...[...touched].map(s => `/producto/${s}`)]);
  for (const c of [before, after]) for (const p of all(c)) if (p.suit.some(s => touched.has(s.slug))) pages.add(`/producto/${p.slug}`);
  for (const slug of new Set([...collectionSlugs(before), ...collectionSlugs(after)])) {
    if ([before, after].some(c => collectionView(c, slug)?.products.some(p => touched.has(p.slug)))) pages.add(`/coleccion/${slug}`);
  }
  return [...pages];
}

/** Collections that have at least one product in stock, for menus and tiles. */
export function activeCollections(c: Catalog) {
  const items = listable(c);
  return COLLECTIONS.filter(k => items.some(p => inCollection(k, p)));
}

/** A product page: listed products first, then existing products that aren't listed (no photo: shown as Agotado). */
export function getProduct(c: Catalog, slug: string): FullProduct | null {
  return c.products.find(p => p.slug === slug) ?? c.unlisted?.find(p => p.slug === slug) ?? null;
}

/** Spread picks across categories so a carousel isn't 8 shirts. */
function roundRobin(list: FullProduct[], n: number): FullProduct[] {
  const byCat = new Map<string, FullProduct[]>();
  for (const p of list) {
    const l = byCat.get(p.category) ?? [];
    l.push(p);
    byCat.set(p.category, l);
  }
  const queues = [...byCat.values()];
  const out: FullProduct[] = [];
  while (out.length < n && queues.some(q => q.length)) {
    for (const q of queues) if (q.length && out.length < n) out.push(q.shift()!);
  }
  return out;
}

export function homeSelections(c: Catalog) {
  const items = listable(c);
  const featured = items.filter(p => p.featured);
  const bySizes = items.slice().sort((a, b) =>
    b.sizes.filter(s => s.inStock).length - a.sizes.filter(s => s.inStock).length || b.units - a.units);
  const essentials = [...featured, ...roundRobin(bySizes.filter(p => !p.featured), 12)].slice(0, 12);
  const fresh = roundRobin(items.slice().sort(newest), 12);
  return {
    essentials: applyOverrides(c, 'inicio-seleccion', essentials, items).slice(0, 16),
    fresh: applyOverrides(c, 'inicio-nuevos', fresh, items).slice(0, 16),
  };
}

const LOOK: Record<string, string[]> = {
  ropa: ['Shirt', 'Tie', 'Pochette', 'Belt', 'Shoes', 'Blazer', 'Trousers', 'Knitwear'],
  accesorios: ['Shirt', 'Blazer', 'Suit', 'Shoes'],
  zapatos: ['Belt', 'Trousers', 'Socks', 'Suit'],
};

export function completeTheLook(c: Catalog, p: FullProduct, n = 8): FullProduct[] {
  const group = p.category === 'Shoes' ? 'zapatos' : collectionOfCategory(p.category)?.group ?? 'ropa';
  const wanted = LOOK[group].filter(cat => cat !== p.category);
  const partners = new Set(p.suit.map(s => s.slug));
  const pool = listable(c).filter(o => o.styleCode !== p.styleCode && !partners.has(o.slug) && wanted.includes(o.category));
  pool.sort((a, b) => wanted.indexOf(a.category) - wanted.indexOf(b.category) || b.units - a.units);
  return roundRobin(pool, n);
}

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Two-word English terms become one search word ("bow tie" → bowtie).
const PHRASES: Array<[RegExp, string]> = [[/\bbow\s+ties?\b/g, 'bowtie'], [/\blight\s+blue\b/g, 'light-blue'], [/\bpocket\s+squares?\b/g, 'pocket-square'], [/\bt\s+shirts?\b/g, 'tshirt']];

/**
 * Every word must match the name, colour, code, collection or category —
 * directly, through SEARCH_SYNONYMS (tuxedo → esmoquin, braces → tirantes…),
 * or in singular (camisas → camisa).
 */
export function searchProducts(c: Catalog, q: string): FullProduct[] {
  let query = strip(q);
  for (const [re, to] of PHRASES) query = query.replace(re, to);
  const terms = query.split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const forms = (t: string) => {
    const out = new Set([t, ...(SEARCH_SYNONYMS[t] ?? [])]);
    if (t.length > 4 && t.endsWith('es')) out.add(t.slice(0, -2));
    if (t.length > 3 && t.endsWith('s')) out.add(t.slice(0, -1));
    for (const f of [...out]) for (const s of SEARCH_SYNONYMS[f] ?? []) out.add(s);
    return [...out];
  };
  const wanted = terms.map(forms);
  return listable(c).filter(p => {
    // The product's own category (not the collection title: "Cinturones y tirantes" would make belts match "tirantes"); suit pieces also answer to "traje".
    const hay = strip(`${p.name} ${p.colorLabel} ${p.styleCode} ${CATEGORY_ES[p.category]?.es ?? ''} ${CATEGORY_PLURAL_ES[p.category] ?? ''} ${p.suitRole || p.category === 'Suit' ? 'traje trajes' : ''}`);
    return wanted.every(f => f.some(w => hay.includes(w)));
  });
}
