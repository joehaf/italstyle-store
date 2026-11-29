/**
 * Minimal in-memory stand-in for the parts of supabase-js the sync uses, so
 * the write rules can be tested without a database. Mirrors PostgREST
 * semantics for: select/insert/update/upsert(onConflict, ignoreDuplicates),
 * eq/lt/gte/is/not-is-null/in, order, range, limit, single.
 */
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

const DEFAULTS: Record<string, () => Row> = {
  products: () => ({ id: randomUUID(), status: 'draft', featured: false, first_seen_at: new Date().toISOString(),
    name_es: null, name_en: null, description_es: null, description_en: null, composition: null, care: null, fit: null }),
  variants: () => ({ id: randomUUID(), stock_total: 0, stock_online: 0, stock_by_bodega: {}, last_seen_at: null, updated_at: new Date().toISOString() }),
  sync_runs: () => ({ started_at: new Date().toISOString(), status: 'running' }),
};

export class FakeDb {
  tables: Record<string, Row[]> = { products: [], variants: [], sync_runs: [], product_images: [] };
  private seq = 0;
  requests = 0;

  insertRow(table: string, row: Row): Row {
    const full = { ...(DEFAULTS[table]?.() ?? {}), ...(table === 'sync_runs' ? { id: ++this.seq } : {}), ...row };
    this.tables[table].push(full);
    return full;
  }

  client(): SupabaseClient {
    return { from: (t: string) => new Query(this, t) } as unknown as SupabaseClient;
  }
}

class Query implements PromiseLike<{ data: unknown; error: null | { message: string } }> {
  private op: 'select' | 'insert' | 'update' | 'upsert' = 'select';
  private filters: Filter[] = [];
  private payload: Row[] = [];
  private patch: Row = {};
  private opts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private sort: { col: string; asc: boolean } | null = null;
  private from_ = 0;
  private to_ = Infinity;
  private single_ = false;
  private returning = false;

  constructor(private db: FakeDb, private table: string) {}

  select(_cols?: string) { if (this.op !== 'select') this.returning = true; return this; }
  insert(rows: Row | Row[]) { this.op = 'insert'; this.payload = ([] as Row[]).concat(rows); return this; }
  update(patch: Row) { this.op = 'update'; this.patch = patch; return this; }
  upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.op = 'upsert'; this.payload = ([] as Row[]).concat(rows); this.opts = opts; return this;
  }
  eq(c: string, v: unknown) { this.filters.push(r => r[c] === v); return this; }
  lt(c: string, v: string) { this.filters.push(r => r[c] != null && String(r[c]) < v); return this; }
  gte(c: string, v: string) { this.filters.push(r => r[c] != null && String(r[c]) >= v); return this; }
  is(c: string, v: null) { this.filters.push(r => r[c] === v); return this; }
  not(c: string, op: string, v: null) { if (op !== 'is') throw new Error('fake: not() only supports is'); this.filters.push(r => r[c] !== v); return this; }
  in(c: string, vs: unknown[]) { const s = new Set(vs); this.filters.push(r => s.has(r[c])); return this; }
  order(col: string, o: { ascending?: boolean } = {}) { this.sort = { col, asc: o.ascending !== false }; return this; }
  range(a: number, b: number) { this.from_ = a; this.to_ = b; return this; }
  limit(n: number) { this.to_ = this.from_ + n - 1; return this; }
  single() { this.single_ = true; return this; }

  private run(): unknown {
    this.db.requests++;
    const rows = this.db.tables[this.table];
    const match = (r: Row) => this.filters.every(f => f(r));
    if (this.op === 'select') {
      let out = rows.filter(match);
      if (this.sort) { const { col, asc } = this.sort; out = [...out].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1)); }
      out = out.slice(this.from_, this.to_ + 1).map(r => ({ ...r }));
      return this.single_ ? out[0] : out;
    }
    if (this.op === 'update') {
      const hit = rows.filter(match);
      for (const r of hit) Object.assign(r, structuredClone(this.patch));
      return this.returning ? hit : null;
    }
    if (this.op === 'insert') {
      const out = this.payload.map(p => this.db.insertRow(this.table, structuredClone(p)));
      return this.single_ ? out[0] : this.returning ? out : null;
    }
    // upsert
    const cols = (this.opts.onConflict ?? 'id').split(',').map(s => s.trim());
    for (const p of this.payload) {
      const existing = rows.find(r => cols.every(c => r[c] === p[c]));
      if (existing) { if (!this.opts.ignoreDuplicates) Object.assign(existing, structuredClone(p)); }
      else this.db.insertRow(this.table, structuredClone(p));
    }
    return null;
  }

  then<A, B>(ok?: ((v: { data: unknown; error: null | { message: string } }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    let result: { data: unknown; error: null | { message: string } };
    try { result = { data: this.run(), error: null }; }
    catch (e) { result = { data: null, error: { message: String(e) } }; }
    return Promise.resolve(result).then(ok, bad);
  }
}
