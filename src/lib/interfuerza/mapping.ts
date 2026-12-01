/**
 * InterFuerza `products` item → store variant. Ported from the dashboard's
 * mapProductPage (src/lib/interfuerza.ts), with two differences:
 *   - the per-bodega stock breakdown is KEPT instead of summed away;
 *   - non-products (services, gift cards, price 0, no stock entry, categories
 *     outside the allow-list) are skipped, with a reason, for the report.
 */
import { normalizeCategory } from './categoryNorm';
import type { IfxProduct, IfxProductCore, IfxStockEntry, MapResult, MappedVariant, SkipReason } from './types';

export interface MapRules {
  allowedCategories: ReadonlySet<string>;
  excludedKeywords: readonly string[];
  excludedStylePrefixes: readonly string[];
  /** null = every bodega counts toward stock_online. */
  allowedBodegas: readonly string[] | null;
  buffer: number;
  /** Merge these style codes into another (config STYLE_ALIASES). */
  styleAliases?: Readonly<Record<string, string>>;
}

/** Same as the dashboard: capitalise each '-'-separated part ("BLU-NAVY" → "Blu-Navy"). */
export function titleCase(s: string): string {
  if (!s) return '';
  return s.split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-');
}

export function coreOf(item: IfxProduct): IfxProductCore {
  return item.Producto ?? item.Product ?? item;
}

export function ifxIdOf(item: IfxProduct | undefined): string {
  if (!item) return '';
  const id = coreOf(item).id;
  return id == null ? '' : String(id).trim();
}

/** Upper-case and strip accents, for case/accent-insensitive comparisons. */
function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
}

const SIZE_ALIASES: Record<string, string> = { '3XL': 'XXX', 'XXXL': 'XXX', '4XL': 'XXXX' };
const ALPHA_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXX', 'XXXX'];
const ONE_SIZE = new Set(['UNI', 'UNICA', 'TU', 'OS', 'ONE SIZE', 'U']);

/** 3XL / XXXL → XXX (same convention as the dashboard and invoice parsers). */
export function normalizeSize(raw: string): string {
  const s = String(raw ?? '').trim();
  return SIZE_ALIASES[s.toUpperCase()] ?? s;
}

/**
 * Sort key so sizes list in a sensible order on a product page:
 * numeric sizes by value (44 < 46 < 48, 9.5 < 10), then S < M < L … XXX,
 * then one-size, then anything unrecognised.
 */
export function sizeSort(size: string): number {
  const s = fold(size);
  const num = /^(\d+(?:[.,]\d+)?)/.exec(s);
  if (num) return Math.round(parseFloat(num[1].replace(',', '.')) * 10);
  const alpha = ALPHA_ORDER.indexOf(s);
  if (alpha >= 0) return 10_000 + alpha;
  if (ONE_SIZE.has(s)) return 10_100;
  return 99_999;
}

/** URL-safe slug: 'Camisa Lino Azul' → 'camisa-lino-azul'. */
export function slugify(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** The first keyword found as a whole word (plural ok: SERVICIOS), or undefined. */
function matchKeyword(text: string, keywords: readonly string[]): string | undefined {
  const t = fold(text);
  return keywords.find(kw => {
    const k = fold(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^A-Z0-9])${k}(E?S)?([^A-Z0-9]|$)`).test(t);
  });
}

/** InterFuerza timestamps are Panama local time ('YYYY-MM-DD hh:mm:ss', UTC-5 all year). */
export function panamaToIso(v: unknown): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(String(v ?? '').trim());
  return m ? `${m[1]}T${m[2]}-05:00` : null;
}

/** First positive price: Precio_Venta → Precio → each PriceLists[].Precio. "0.00" falls through. */
export function priceOf(item: IfxProduct): number {
  const core = coreOf(item);
  const candidates = [core.Precio_Venta, core.Precio, ...(item.PriceLists ?? []).map(p => p.Precio)];
  for (const c of candidates) {
    const n = Number(c);
    if (c != null && c !== '' && Number.isFinite(n) && n > 0) return Math.round(n * 100) / 100;
  }
  return 0;
}

function toInt(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function mapVariant(item: IfxProduct, rules: MapRules): MapResult {
  const core = coreOf(item);
  const rawCategory = String(core.Category_L1 ?? '').trim();
  const category = normalizeCategory(rawCategory);
  const rawStyle = String(core.Marca ?? '').trim();
  const styleCode = rules.styleAliases?.[rawStyle.toUpperCase()] ?? rawStyle;
  const name = String(core.Nombre ?? '').trim();
  // InStock is a SIBLING of Producto on the item, never inside it.
  const entries = Array.isArray(item.InStock) ? item.InStock : [];
  const units = (e: IfxStockEntry) => toInt(e.Available ?? e.InStock ?? e.Instock ?? 0);
  const skip = (reason: SkipReason, matched?: string): MapResult => ({
    ok: false, reason, category, rawCategory, styleCode, name,
    stock: entries.reduce((s, e) => s + units(e), 0),
    ...(matched ? { matched } : {}),
  });

  const ifxId = ifxIdOf(item);
  if (!ifxId) return skip('no_id');
  if (!styleCode) return skip('no_marca');

  // InterFuerza marks services (tailoring, alterations…) with Type ≠ PRODUCTO.
  if (fold(String(core.Type ?? '')).startsWith('SERV')) return skip('service');

  const foldedCode = fold(styleCode);
  if (rules.excludedStylePrefixes.some(p => foldedCode.startsWith(fold(p)))) return skip('excluded_style_prefix');
  const kw = matchKeyword(`${name} | ${rawCategory} | ${styleCode}`, rules.excludedKeywords);
  if (kw) return skip('excluded_keyword', kw);
  if (!rules.allowedCategories.has(category)) return skip('category_not_allowed');

  const price = priceOf(item);
  if (price <= 0) return skip('price_zero');
  if (entries.length === 0) return skip('no_stock_entry');

  const allowed = rules.allowedBodegas ? new Set(rules.allowedBodegas.map(fold)) : null;
  const stockByBodega: Record<string, number> = {};
  let stockTotal = 0;
  let stockAllowed = 0;
  for (const e of entries) {
    const bodega = String(e.WareHouse ?? e.Warehouse ?? e.Bodega ?? '').trim() || '(sin bodega)';
    const available = units(e);
    stockByBodega[bodega] = (stockByBodega[bodega] ?? 0) + available;
    stockTotal += available;
    if (!allowed || allowed.has(fold(bodega))) stockAllowed += available;
  }

  const size = normalizeSize(String(core.Category_L3 ?? ''));
  const variant: MappedVariant = {
    ifxId,
    styleCode,
    sourceStyle: rawStyle,
    itemNumber: String(core.Item_Number ?? '').trim(),
    color: titleCase(String(core.Category_L2 ?? '').trim()),
    category,
    rawCategory,
    size,
    sizeSort: sizeSort(size),
    name,
    price,
    stockTotal,
    stockByBodega,
    stockAllowed,
    stockOnline: Math.max(0, stockAllowed - rules.buffer),
    updated: String(core.Updated ?? '').trim(),
    createdAt: panamaToIso(core.Created),
  };
  return { ok: true, variant };
}

export const productKey = (v: Pick<MappedVariant, 'styleCode' | 'color'>) => `${v.styleCode}|${v.color}`;
export const variantKey = (v: Pick<MappedVariant, 'styleCode' | 'color' | 'size'>) => `${v.styleCode}|${v.color}|${v.size}`;

/** Natural order so PRO2 < PRO139 < PRO1831. */
function compareIds(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true });
}

export interface DedupeResult {
  variants: MappedVariant[];
  /** Same Producto.id seen again on another page (normal; InterFuerza repeats items). */
  repeatedIds: number;
  /** Different Producto.ids with the same style|colour|size, merged into one variant. */
  keyCollisions: Array<{ key: string; kept: string; merged: string[]; stock: number[] }>;
}

/**
 * 1. By Producto.id: first occurrence wins (the repeats across pages).
 * 2. By style|colour|size. InterFuerza sometimes has the same size under two
 *    records (e.g. re-created for a new season). They are separate POS records,
 *    so their stock is ADDED together. The variant keeps the lowest id (stable
 *    from run to run) and the price of the most recently updated record.
 */
export function dedupe(variants: MappedVariant[], buffer = 0): DedupeResult {
  const byId = new Map<string, MappedVariant>();
  let repeatedIds = 0;
  for (const v of variants) {
    if (byId.has(v.ifxId)) repeatedIds++;
    else byId.set(v.ifxId, v);
  }

  // Same code + colour + size under different ids = one item entered twice: merge.
  // Different codes of a merged group (STYLE_ALIASES) stay separate rows, so each
  // keeps its own stock and orders can say which code to take.
  const groups = new Map<string, MappedVariant[]>();
  for (const v of byId.values()) {
    const key = `${v.sourceStyle ?? v.styleCode}|${variantKey(v)}`;
    const g = groups.get(key);
    if (g) g.push(v); else groups.set(key, [v]);
  }

  const out: MappedVariant[] = [];
  const keyCollisions: DedupeResult['keyCollisions'] = [];
  for (const group of groups.values()) {
    if (group.length === 1) { out.push(group[0]); continue; }
    const byIdOrder = [...group].sort((a, b) => compareIds(a.ifxId, b.ifxId));
    const newest = [...group].sort((a, b) => (b.updated > a.updated ? 1 : b.updated < a.updated ? -1 : compareIds(b.ifxId, a.ifxId)))[0];
    const stockByBodega: Record<string, number> = {};
    for (const v of group) for (const [b, n] of Object.entries(v.stockByBodega)) stockByBodega[b] = (stockByBodega[b] ?? 0) + n;
    const stockAllowed = group.reduce((s, v) => s + v.stockAllowed, 0);
    out.push({
      ...byIdOrder[0],
      price: newest.price,
      updated: newest.updated,
      stockByBodega,
      stockTotal: group.reduce((s, v) => s + v.stockTotal, 0),
      stockAllowed,
      stockOnline: Math.max(0, stockAllowed - buffer),
    });
    keyCollisions.push({ key: variantKey(group[0]), kept: byIdOrder[0].ifxId, merged: byIdOrder.slice(1).map(v => v.ifxId), stock: byIdOrder.map(v => v.stockTotal) });
  }
  return { variants: out, repeatedIds, keyCollisions };
}
