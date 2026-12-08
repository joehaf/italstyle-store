import 'server-only';
import { manualImages } from '@/config/manual-images';
import { STYLE_ALIASES } from '@/config/sync';
import { colorHex, colorLabel, displayName, fixColorInName } from '../naming';
import { ordersDb } from '../orders';
import { buildDemoRows } from '../demo-catalog';
import { salePrice } from '../sale';

/** One row in /admin/productos: a style + colour, with its stock and sale. */
export interface AdminProduct {
  id: string; slug: string; style: string; color: string; colorLabel: string; category: string; name: string;
  status: string; image: string | null;
  stock: number; sizes: Array<{ size: string; stock: number }>;
  regular: number; price: number; salePercent: number | null; salePrice: number | null;
  /** Swatch colour (CSS background). */
  hex: string;
  /** Why it was hidden ("PV 2026 retirado"); needs migration 0008. */
  hiddenLabel: string | null;
  /** First time InterFuerza had it (oldest size), ISO date. */
  createdAt: string | null;
}

export interface AdminFilters { q: string; maxStock: number | null; withZero: boolean; sale: 'all' | 'yes' | 'no'; category: string; visibility?: 'all' | 'shown' | 'hidden' | 'nophoto' }

type Db = NonNullable<ReturnType<typeof ordersDb>>;

async function all<T>(db: Db, table: string, cols: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(cols).order('id').range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data as T[]));
    if (!data || data.length < 1000) return out;
  }
}

type P = { id: string; style_code: string; color: string; category: string; slug: string; name_es: string | null; status: string; sale_percent?: number | null; sale_price?: number | null; hidden_label?: string | null };
type V = { product_id: string; size: string; size_sort: number | null; stock_online: number; price: number | string | null; ifx_created_at?: string | null };
type I = { product_id: string; url: string; position: number | null };

/** Merged codes have their own rows per size: add them up. */
function perSize(vs: Array<{ size: string; stock_online: number }>): Array<{ size: string; stock: number }> {
  const m = new Map<string, number>();
  for (const v of vs) m.set(v.size, (m.get(v.size) ?? 0) + Math.max(0, v.stock_online));
  return [...m].map(([size, stock]) => ({ size, stock }));
}

/** Every product with stock and sale, read with the server key (drafts and sold-out included). */
/** Is the store still in preview (not public)? null = unknown. */
export async function loadPreview(): Promise<boolean | null> {
  const db = ordersDb();
  if (!db) return null;
  const { data } = await db.from('store_settings').select('catalog_preview').eq('id', 1).maybeSingle();
  return data ? !!data.catalog_preview : null;
}

export async function loadAdminProducts(): Promise<{ rows: AdminProduct[]; saleColumns: boolean; labelColumn: boolean }> {
  const db = ordersDb();
  if (!db && process.env.NODE_ENV !== 'production') return demoRows();   // local design work only
  if (!db) throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY en Vercel.');
  const base = 'id, style_code, color, category, slug, name_es, status';
  // Newer columns come from migrations 0004 (sales) and 0008 (hide labels): read what exists.
  let saleColumns = true;
  let labelColumn = true;
  let products: P[] | null = null;
  for (const cols of [`${base}, sale_percent, sale_price, hidden_label`, `${base}, sale_percent, sale_price`, base]) {
    try { products = await all<P>(db, 'products', cols); break; } catch (e) {
      if (!/sale_|hidden_label/.test(String(e))) throw e;
    }
    if (cols.includes('hidden_label')) labelColumn = false; else saleColumns = false;
  }
  if (!products) throw new Error('products: no se pudo leer.');
  const [variants, images] = await Promise.all([
    all<V>(db, 'variants', 'id, product_id, size, size_sort, stock_online, price, ifx_created_at')
      .catch(() => all<V>(db, 'variants', 'id, product_id, size, size_sort, stock_online, price')),
    all<I>(db, 'product_images', 'id, product_id, url, position'),
  ]);
  const vBy = new Map<string, V[]>();
  for (const v of variants) (vBy.get(v.product_id) ?? vBy.set(v.product_id, []).get(v.product_id)!).push(v);
  const img = new Map<string, I>();
  for (const i of images) { const cur = img.get(i.product_id); if (!cur || (i.position ?? 0) < (cur.position ?? 0)) img.set(i.product_id, i); }

  const rows: AdminProduct[] = [];
  for (const p of products) {
    if (STYLE_ALIASES[p.style_code.trim().toUpperCase()]) continue;   // merged into another code
    const vs = (vBy.get(p.id) ?? []).slice().sort((a, b) => (a.size_sort ?? 99_999) - (b.size_sort ?? 99_999));
    const prices = vs.map(v => Number(v.price)).filter(n => Number.isFinite(n) && n > 0);
    const regular = prices.length ? Math.min(...prices) : 0;
    const label = colorLabel(p.color);
    const manual = manualImages(p.style_code, label);
    rows.push({
      id: p.id, slug: p.slug, style: p.style_code, color: p.color, colorLabel: label, category: p.category,
      name: (manual?.replace && manual.name) || fixColorInName(p.name_es?.trim() ?? '', p.color, p.category) || manual?.name || displayName(p.category, p.color), status: p.status,
      image: (manual?.replace ? manual.images[0] : null) ?? img.get(p.id)?.url ?? manual?.images[0] ?? null,
      stock: vs.reduce((s, v) => s + Math.max(0, v.stock_online), 0),
      sizes: perSize(vs),
      regular, price: regular > 0 ? salePrice(regular, p) : 0,
      salePercent: p.sale_percent != null ? Number(p.sale_percent) : null,
      salePrice: p.sale_price != null ? Number(p.sale_price) : null,
      hex: colorHex(p.color),
      hiddenLabel: p.hidden_label?.trim() || null,
      createdAt: vs.map(v => v.ifx_created_at).filter((d): d is string => !!d).sort()[0] ?? null,
    });
  }
  rows.sort((a, b) => a.style.localeCompare(b.style) || a.colorLabel.localeCompare(b.colorLabel));
  return { rows, saleColumns, labelColumn };
}

/** Search words must all appear in code, name, colour or category ("cong50", "camisa azul"). */
export function filterProducts(rows: AdminProduct[], f: AdminFilters): AdminProduct[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(r => {
    if (!f.withZero && r.stock <= 0) return false;
    if (f.maxStock != null && !(r.stock < f.maxStock)) return false;
    if (f.category && r.category !== f.category) return false;
    if (f.visibility === 'hidden' && r.status !== 'hidden') return false;
    if (f.visibility === 'shown' && (r.status === 'hidden' || !r.image)) return false;
    if (f.visibility === 'nophoto' && r.image) return false;
    const onSale = r.price < r.regular;
    if (f.sale === 'yes' && !onSale) return false;
    if (f.sale === 'no' && onSale) return false;
    if (!words.length) return true;
    const hay = `${r.style} ${r.name} ${r.colorLabel} ${r.color} ${r.category}`.toLowerCase();
    return words.every(w => hay.includes(w));
  });
}

/** Local dev without Supabase: the demo catalog, so the page can be designed. */
async function demoRows(): Promise<{ rows: AdminProduct[]; saleColumns: boolean; labelColumn: boolean }> {
  const d = buildDemoRows();
  const rows: AdminProduct[] = d.products.map(p => {
    const vs = d.variants.filter(v => v.product_id === p.id);
    const regular = Math.min(...vs.map(v => Number(v.price)));
    return {
      id: p.id, slug: p.slug, style: p.style_code, color: p.color, colorLabel: colorLabel(p.color), category: p.category,
      name: displayName(p.category, p.color), status: p.status, image: null,
      stock: vs.reduce((s, v) => s + v.stock_online, 0), sizes: perSize(vs),
      regular, price: regular, salePercent: null, salePrice: null,
      hex: colorHex(p.color), hiddenLabel: null, createdAt: vs.map(v => v.ifx_created_at).filter((d): d is string => !!d).sort()[0] ?? null,
    };
  });
  return { rows, saleColumns: true, labelColumn: true };
}
