/**
 * InterFuerza `products` item → store variant. Ported from the dashboard's
 * mapProductPage (src/lib/interfuerza.ts), with two differences:
 *   - the per-bodega stock breakdown is KEPT instead of summed away;
 *   - non-products (services, gift cards, price 0, no stock entry, categories
 *     outside the allow-list) are skipped, with a reason, for the report.
 */
import { normalizeCategory } from './categoryNorm';
import type { IfxProduct, IfxProductCore, MapResult, MappedVariant } from './types';

export interface MapRules {
  allowedCategories: ReadonlySet<string>;
  excludedKeywords: readonly string[];
  excludedStylePrefixes: readonly string[];
  /** null = every bodega counts toward stock_online. */
  allowedBodegas: readonly string[] | null;
  buffer: number;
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

function containsKeyword(text: string, keywords: readonly string[]): boolean {
  const t = fold(text);
  return keywords.some(kw => {
    const k = fold(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^A-Z0-9])${k}(E?S)?([^A-Z0-9]|$)`).test(t);   // plural ok: SERVICIOS
  });
}

function toInt(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function mapVariant(item: IfxProduct, rules: MapRules): MapResult {
  const core = coreOf(item);
  const rawCategory = String(core.Category_L1 ?? '').trim();
  const category = normalizeCategory(rawCategory);
  const skip = (reason: Exclude<MapResult, { ok: true }>['reason']): MapResult =>
    ({ ok: false, reason, category, rawCategory });

  const ifxId = ifxIdOf(item);
  if (!ifxId) return skip('no_id');

  const styleCode = String(core.Marca ?? '').trim();
  if (!styleCode) return skip('no_marca');

  // InterFuerza marks services (tailoring, alterations…) with Type ≠ PRODUCTO.
  if (fold(String(core.Type ?? '')).startsWith('SERV')) return skip('service');

  const name = String(core.Nombre ?? '').trim();
  const foldedCode = fold(styleCode);
  if (rules.excludedStylePrefixes.some(p => foldedCode.startsWith(fold(p)))) return skip('excluded_style_prefix');
  if (containsKeyword(`${name} | ${rawCategory} | ${styleCode}`, rules.excludedKeywords)) return skip('excluded_keyword');
  if (!rules.allowedCategories.has(category)) return skip('category_not_allowed');

  // Price precedence from the dashboard: Precio_Venta → Precio → PriceLists[0].Precio
  const price = Number(core.Precio_Venta ?? core.Precio ?? item.PriceLists?.[0]?.Precio ?? 0);
  if (!Number.isFinite(price) || price <= 0) return skip('price_zero');

  // InStock is a SIBLING of Producto on the item, never inside it.
  const entries = Array.isArray(item.InStock) ? item.InStock : [];
  if (entries.length === 0) return skip('no_stock_entry');

  const allowed = rules.allowedBodegas ? new Set(rules.allowedBodegas.map(fold)) : null;
  const stockByBodega: Record<string, number> = {};
  let stockTotal = 0;
  let allowedTotal = 0;
  for (const e of entries) {
    const bodega = String(e.WareHouse ?? e.Warehouse ?? e.Bodega ?? '').trim() || '(sin bodega)';
    const available = toInt(e.Available ?? e.InStock ?? e.Instock ?? 0);
    stockByBodega[bodega] = (stockByBodega[bodega] ?? 0) + available;
    stockTotal += available;
    if (!allowed || allowed.has(fold(bodega))) allowedTotal += available;
  }

  const size = normalizeSize(String(core.Category_L3 ?? ''));
  const variant: MappedVariant = {
    ifxId,
    styleCode,
    color: titleCase(String(core.Category_L2 ?? '').trim()),
    category,
    rawCategory,
    size,
    sizeSort: sizeSort(size),
    name,
    price: Math.round(price * 100) / 100,
    stockTotal,
    stockByBodega,
    stockOnline: Math.max(0, allowedTotal - rules.buffer),
  };
  return { ok: true, variant };
}

export const productKey = (v: Pick<MappedVariant, 'styleCode' | 'color'>) => `${v.styleCode}|${v.color}`;
export const variantKey = (v: Pick<MappedVariant, 'styleCode' | 'color' | 'size'>) => `${v.styleCode}|${v.color}|${v.size}`;

function compareIds(a: string, b: string): number {
  const na = Number(a), nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface DedupeResult {
  variants: MappedVariant[];
  /** Same Producto.id seen again on another page (normal; InterFuerza repeats items). */
  repeatedIds: number;
  /** Different Producto.id but same style|colour|size: kept the lowest id. */
  keyCollisions: Array<{ key: string; kept: string; dropped: string }>;
}

/**
 * 1. By Producto.id: first occurrence wins (the repeats across pages).
 * 2. By style|colour|size, like the dashboard. If two DIFFERENT ids share a
 *    key, keep the lowest id so the choice is stable from one run to the next
 *    (otherwise the product page could flip between two variant rows).
 */
export function dedupe(variants: MappedVariant[]): DedupeResult {
  const byId = new Map<string, MappedVariant>();
  let repeatedIds = 0;
  for (const v of variants) {
    if (byId.has(v.ifxId)) repeatedIds++;
    else byId.set(v.ifxId, v);
  }

  const byKey = new Map<string, MappedVariant>();
  const keyCollisions: DedupeResult['keyCollisions'] = [];
  for (const v of byId.values()) {
    const key = variantKey(v);
    const prev = byKey.get(key);
    if (!prev) { byKey.set(key, v); continue; }
    const [kept, dropped] = compareIds(v.ifxId, prev.ifxId) < 0 ? [v, prev] : [prev, v];
    byKey.set(key, kept);
    keyCollisions.push({ key, kept: kept.ifxId, dropped: dropped.ifxId });
  }
  return { variants: [...byKey.values()], repeatedIds, keyCollisions };
}
