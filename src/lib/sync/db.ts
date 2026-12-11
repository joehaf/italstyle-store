/**
 * Supabase writes for the sync job. Uses the service-role key (bypasses RLS).
 *
 * Ownership rule (plan §3): the sync writes ONLY
 *   products: style_code, color, category, slug, status='draft' — on INSERT of a
 *             new product. Existing products are never updated, so editorial
 *             fields (names, descriptions, status, featured…) are never touched.
 *   variants: product_id, ifx_id, size, size_sort, price, stock_total,
 *             stock_by_bodega, stock_online, last_seen_at, updated_at.
 * Nothing is ever deleted: variants InterFuerza stops returning go to stock 0.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { productKey, slugify } from '../interfuerza/mapping';
import type { MappedVariant } from '../interfuerza/types';

export type SyncKind = 'full' | 'stock';
export type RunStatus = 'running' | 'ok' | 'failed' | 'aborted';

const PAGE = 1000;     // PostgREST default max rows per select
const CHUNK = 500;     // rows per insert/upsert/update request

export function createDb(url: string, serviceRoleKey: string): SupabaseClient {
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Supabase ${what}: ${res.error.message}`);
  return res.data;
}

function chunks<T>(arr: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export async function selectAll<T>(db: SupabaseClient, table: string, columns: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = check(await db.from(table).select(columns).order('id').range(from, from + PAGE - 1), `select ${table}`) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

// ─── sync_runs ──────────────────────────────────────────────────────────────

/** A run killed mid-way (e.g. workflow timeout) stays 'running' forever; close it. */
export async function abortStaleRuns(db: SupabaseClient, olderThanMinutes = 120): Promise<void> {
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000).toISOString();
  check(await db.from('sync_runs')
    .update({ status: 'aborted', finished_at: new Date().toISOString(), error: 'never finished (process killed or timed out)' })
    .eq('status', 'running').lt('started_at', cutoff), 'close stale runs');
}

export async function startRun(db: SupabaseClient, kind: SyncKind, startedAt: string): Promise<number> {
  const row = check(await db.from('sync_runs').insert({ kind, status: 'running', started_at: startedAt }).select('id').single(), 'insert sync_runs') as { id: number };
  return row.id;
}

export interface RunStats {
  pages?: number;
  variants_seen?: number;
  created?: number;
  updated?: number;
  zeroed?: number;
  error?: string;
}

/**
 * Tell the website the catalog changed (store_settings.updated_at): its servers
 * keep their downloaded copy until this stamp moves. Never fails the run.
 */
export async function touchCatalog(db: SupabaseClient): Promise<void> {
  try {
    const { error } = await db.from('store_settings').update({ updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) console.warn(`catalog stamp: ${error.message}`);
  } catch (e) { console.warn(`catalog stamp: ${String(e)}`); }
}

export async function finishRun(db: SupabaseClient, id: number, status: RunStatus, stats: RunStats): Promise<void> {
  if (status === 'ok') await touchCatalog(db);
  check(await db.from('sync_runs').update({ status, finished_at: new Date().toISOString(), ...stats }).eq('id', id), 'update sync_runs');
}

export async function lastSuccessfulVariantCount(db: SupabaseClient): Promise<number | null> {
  const rows = check(await db.from('sync_runs').select('variants_seen')
    .eq('status', 'ok').not('variants_seen', 'is', null)
    .order('started_at', { ascending: false }).limit(1), 'read last run') as Array<{ variants_seen: number }>;
  return rows[0]?.variants_seen ?? null;
}

/** Start of "today" in Panama (UTC-5 all year, no daylight saving), as an ISO string. */
export function panamaDayStartUtc(now = new Date()): string {
  const panama = new Date(now.getTime() - 5 * 3600_000);
  return new Date(Date.UTC(panama.getUTCFullYear(), panama.getUTCMonth(), panama.getUTCDate(), 5)).toISOString();
}

export async function todaysFullRunOk(db: SupabaseClient, now = new Date()): Promise<boolean> {
  const rows = check(await db.from('sync_runs').select('id')
    .eq('kind', 'full').eq('status', 'ok').gte('started_at', panamaDayStartUtc(now)).limit(1), 'read today\'s runs') as unknown[];
  return rows.length > 0;
}

// ─── products + variants ────────────────────────────────────────────────────

interface ProductRow { id: string; style_code: string; color: string; slug: string }
interface VariantRow { id: string; ifx_id: string; product_id: string }

export interface WriteStats {
  createdProducts: number;
  createdVariants: number;
  updatedVariants: number;
  /** stock mode only: variants not in the database yet (created by the next full sync). */
  skippedNew: number;
}

function uniqueSlug(v: MappedVariant, taken: Set<string>): string {
  const base = slugify(`${v.category} ${v.color} ${v.styleCode}`) || slugify(v.styleCode) || 'producto';
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  taken.add(slug);
  return slug;
}

export async function writeVariants(
  db: SupabaseClient,
  variants: MappedVariant[],
  kind: SyncKind,
  seenAt: string,
): Promise<WriteStats> {
  const stats: WriteStats = { createdProducts: 0, createdVariants: 0, updatedVariants: 0, skippedNew: 0 };

  let products = await selectAll<ProductRow>(db, 'products', 'id, style_code, color, slug');
  const productId = new Map(products.map(p => [`${p.style_code}|${p.color}`, p.id]));

  // ── full: create products we haven't seen, as 'draft'. INSERT only ────────
  if (kind === 'full') {
    const taken = new Set(products.map(p => p.slug));
    const fresh = new Map<string, Record<string, unknown>>();
    for (const v of variants) {
      const key = productKey(v);
      if (productId.has(key) || fresh.has(key)) continue;
      fresh.set(key, { style_code: v.styleCode, color: v.color, category: v.category, slug: uniqueSlug(v, taken), status: 'draft' });
    }
    for (const batch of chunks([...fresh.values()])) {
      // ignoreDuplicates → ON CONFLICT DO NOTHING: an existing row is never modified.
      check(await db.from('products').upsert(batch, { onConflict: 'style_code,color', ignoreDuplicates: true }), 'insert products');
    }
    stats.createdProducts = fresh.size;
    if (fresh.size > 0) {
      products = await selectAll<ProductRow>(db, 'products', 'id, style_code, color, slug');
      for (const p of products) productId.set(`${p.style_code}|${p.color}`, p.id);
    }
  }

  // ── variants: upsert synced fields only ───────────────────────────────────
  const existing = new Map((await selectAll<VariantRow>(db, 'variants', 'id, ifx_id, product_id')).map(v => [v.ifx_id, v]));
  const rows: Record<string, unknown>[] = [];
  for (const v of variants) {
    const known = existing.get(v.ifxId);
    if (kind === 'stock' && !known) { stats.skippedNew++; continue; }
    const pid = productId.get(productKey(v)) ?? known?.product_id;
    if (!pid) { stats.skippedNew++; continue; }
    if (known) stats.updatedVariants++; else stats.createdVariants++;
    rows.push({
      product_id: pid,
      ifx_id: v.ifxId,
      size: v.size,
      size_sort: v.sizeSort,
      price: v.price,
      stock_total: v.stockTotal,
      stock_by_bodega: v.stockByBodega,
      stock_online: v.stockOnline,
      last_seen_at: seenAt,
      updated_at: seenAt,
      ifx_created_at: v.createdAt,
      source_style: v.sourceStyle ?? v.styleCode,
      item_number: v.itemNumber || null,
    });
  }
  let withCreated = true;
  let withSource = true;
  for (const batch of chunks(rows)) {
    let payload = withCreated ? batch : batch.map(({ ifx_created_at: _c, ...r }) => r);
    if (!withSource) payload = payload.map(({ source_style: _s, item_number: _i, ...r }) => r);
    let res = await db.from('variants').upsert(payload, { onConflict: 'ifx_id' });
    if (res.error && withSource && /source_style|item_number/.test(res.error.message)) {
      // Migration 0005 not run yet: write everything else.
      console.warn('⚠ variants.source_style missing (run supabase/migrations/0005_variant_source.sql). Continuing without it.');
      withSource = false;
      payload = payload.map(({ source_style: _s, item_number: _i, ...r }) => r);
      res = await db.from('variants').upsert(payload, { onConflict: 'ifx_id' });
    }
    if (res.error && withCreated && /ifx_created_at/.test(res.error.message)) {
      // Migration 0002 not run yet: write everything else, skip the new column.
      console.warn('⚠ variants.ifx_created_at missing (run supabase/migrations/0002_storefront.sql). Continuing without it.');
      withCreated = false;
      check(await db.from('variants').upsert(payload.map(({ ifx_created_at: _c, ...r }) => r), { onConflict: 'ifx_id' }), 'upsert variants');
      continue;
    }
    check(res, 'upsert variants');
  }
  return stats;
}

/**
 * Variants this run didn't see → stock 0. Never deleted, so their product
 * page, photos and descriptions survive a restock. Already-zero rows are left
 * alone. Returns how many were zeroed.
 */
export async function zeroMissing(db: SupabaseClient, seenAt: string): Promise<number> {
  type Row = { id: string; stock_total: number; stock_online: number };
  const stale: Row[] = [];
  for (const nullSeen of [false, true]) {
    for (let from = 0; ; from += PAGE) {
      let q = db.from('variants').select('id, stock_total, stock_online');
      q = nullSeen ? q.is('last_seen_at', null) : q.lt('last_seen_at', seenAt);
      const rows = check(await q.order('id').range(from, from + PAGE - 1), 'select stale variants') as Row[];
      stale.push(...rows);
      if (rows.length < PAGE) break;
    }
  }
  const ids = stale.filter(r => r.stock_total !== 0 || r.stock_online !== 0).map(r => r.id);
  const now = new Date().toISOString();
  for (const batch of chunks(ids, 200)) {   // ids go in the URL; keep it short
    check(await db.from('variants').update({ stock_total: 0, stock_online: 0, stock_by_bodega: {}, updated_at: now }).in('id', batch), 'zero missing variants');
  }
  return ids.length;
}
