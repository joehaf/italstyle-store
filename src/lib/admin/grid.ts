/**
 * The photo grid of /admin/productos/fotos: one card per model (style code)
 * with its colours, and the filters used to go through the store.
 * Pure functions, shared by the server page and the browser.
 */
import type { AdminProduct } from './products';

export interface GridColour {
  id: string; slug: string; colorLabel: string; hex: string; image: string | null;
  stock: number; status: string; hiddenLabel: string | null;
  regular: number; price: number; salePercent: number | null; salePrice: number | null;
  createdAt: string | null;
}
export interface GridModel { style: string; name: string; category: string; createdAt: string | null; colours: GridColour[] }

/** On the website: not hidden, with a photo and stock. */
export const onWeb = (c: GridColour) => c.status !== 'hidden' && !!c.image && c.stock > 0;
export const onSale = (c: GridColour) => c.regular > 0 && c.price < c.regular;

/** "Pantalón chino azul" + "Pantalón chino negro" → "Pantalón chino". */
function modelName(rows: AdminProduct[]): string {
  const words = rows.map(r => r.name.split(/\s+/));
  let n = 0;
  while (words.every(w => w.length > n + 1 && w[n].toLowerCase() === words[0][n].toLowerCase())) n++;
  if (rows.length > 1 && n > 0) return words[0].slice(0, n).join(' ');
  const r = rows[0];
  return r.name.toLowerCase().endsWith(` ${r.colorLabel.toLowerCase()}`) ? r.name.slice(0, -r.colorLabel.length - 1) : r.name;
}

export function toModels(rows: AdminProduct[]): GridModel[] {
  const by = new Map<string, AdminProduct[]>();
  for (const r of rows) (by.get(r.style) ?? by.set(r.style, []).get(r.style)!).push(r);
  return [...by.entries()].map(([style, rs]) => {
    // Colours on the website first, so the card's photo is one people see.
    const colours: GridColour[] = rs.map(r => ({
      id: r.id, slug: r.slug, colorLabel: r.colorLabel, hex: r.hex, image: r.image, stock: r.stock, status: r.status,
      hiddenLabel: r.hiddenLabel, regular: r.regular, price: r.price, salePercent: r.salePercent, salePrice: r.salePrice, createdAt: r.createdAt,
    })).sort((a, b) => Number(onWeb(b)) - Number(onWeb(a)) || b.stock - a.stock);
    const created = colours.map(c => c.createdAt).filter((d): d is string => !!d).sort()[0] ?? null;
    return { style, name: modelName(rs), category: rs[0].category, createdAt: created, colours };
  });
}

export type GridView = 'web' | 'hidden' | 'all';
export type GridSort = 'new' | 'old' | 'stock';
export interface GridFilter {
  q: string;
  category: string;              // '' = all
  view: GridView;
  saleOnly: boolean;
  label: string;                 // '' = any; a hide label
  until: string;                 // '' = any; 'YYYY-MM': arrived in that month or before
  soldOut: boolean;              // include colours with no stock
  sort: GridSort;
}
export const DEFAULT_FILTER: GridFilter = { q: '', category: '', view: 'web', saleOnly: false, label: '', until: '', soldOut: false, sort: 'new' };

export function colourMatches(c: GridColour, f: GridFilter): boolean {
  if (f.view === 'web' && !onWeb(c)) return false;
  if (f.view === 'hidden' && c.status !== 'hidden') return false;
  if (f.view !== 'web' && !f.soldOut && c.stock <= 0) return false;
  if (f.saleOnly && !onSale(c)) return false;
  if (f.label && c.hiddenLabel !== f.label) return false;
  if (f.until && !(c.createdAt && c.createdAt.slice(0, 7) <= f.until)) return false;
  return true;
}

/** Models with at least one matching colour; `shown` = those colours (what a click on the card selects). */
export function filterModels(models: GridModel[], f: GridFilter): Array<GridModel & { shown: GridColour[] }> {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const out = models
    .filter(m => !f.category || m.category === f.category)
    .filter(m => {
      if (!words.length) return true;
      const hay = `${m.style} ${m.name} ${m.colours.map(c => c.colorLabel).join(' ')}`.toLowerCase();
      return words.every(w => hay.includes(w));
    })
    .map(m => ({ ...m, shown: m.colours.filter(c => colourMatches(c, f)) }))
    .filter(m => m.shown.length > 0);
  const stock = (m: GridModel) => m.colours.reduce((s, c) => s + c.stock, 0);
  out.sort(f.sort === 'stock' ? (a, b) => stock(b) - stock(a)
    : f.sort === 'old' ? (a, b) => (a.createdAt ?? '9').localeCompare(b.createdAt ?? '9')
    : (a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return out;
}

/** Months with arrivals, newest first: ['2026-11', '2026-10', …]. */
export const arrivalMonths = (models: GridModel[]) =>
  [...new Set(models.flatMap(m => m.colours.map(c => c.createdAt?.slice(0, 7)).filter((d): d is string => !!d)))].sort().reverse();

/** Hide labels in use, with how many colours carry each. */
export function hideLabels(models: GridModel[]): Array<[string, number]> {
  const n = new Map<string, number>();
  for (const m of models) for (const c of m.colours) if (c.hiddenLabel) n.set(c.hiddenLabel, (n.get(c.hiddenLabel) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
}
