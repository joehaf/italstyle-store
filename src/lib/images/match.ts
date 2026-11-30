/**
 * Match InterFuerza variants to Dan John's Shopify products (for photos).
 * Tiers, most to least certain:
 *   barcode  same barcode (InterFuerza UPC_Code = Shopify Variant Barcode)
 *   sku      same SKU: Item_Number without the size = Shopify Variant SKU
 *   season   same model, fabric and colour, different season letter
 *            (XUTM54-1428-ARTBIANCO ↔ XUOM54-1428-ARTBIANCO)
 *   colour   same style code and colour, fabric unknown/different; fabric
 *            codes in FABRIC_ALIASES count as the same (CONG50-R300 ↔ CONG50-R330)
 */
import { FABRIC_ALIASES } from '../../config/sync';

export interface ShopifyProduct {
  handle: string; title: string; sku: string; barcodes: string[];
  color: string; vendor: string; images: string[]; body: string;
}

export interface IfxVariantInfo {
  productKey: string;     // `${style_code}|${color}` as stored in Supabase
  styleCode: string;
  color: string;          // Category_L2 as InterFuerza sends it
  size: string;           // Category_L3 raw
  itemNumber: string;
  upc: string;
}

export type Tier = 'barcode' | 'sku' | 'season' | 'colour';
export const TIER_ORDER: Tier[] = ['barcode', 'sku', 'season', 'colour'];

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9-]/g, '');
const colourCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Season letter is the 3rd character: XUTM54-1428 → XU?M54-1428. */
const wild = (style: string) => (style.length > 3 ? style.slice(0, 2) + '?' + style.slice(3) : style);

interface ParsedSku { style: string; fabric: string; colour: string }

/** 'XUOI03-2677-PSWBLU' → style XUOI03-2677, fabric PSW, colour BLU */
export function parseShopifySku(sku: string): ParsedSku | null {
  const m = /^([A-Z0-9]+-[A-Z0-9]+)-([A-Z]{3})([A-Z0-9]+)$/.exec(norm(sku).replace(/-+$/, ''));
  return m ? { style: m[1], fabric: m[2], colour: m[3] } : null;
}

const SIZE_TAIL = /(\d{2,3}(\/\d{2,3})?|[2-4]XL|X{0,3}S|M|X{0,3}L|XXXX?|UNI|TU)$/;

/** 'CONC11-1101-YIWBIANCO37' (size 37) → { base: 'CONC11-1101-YIWBIANCO', fabric: 'YIW', colour: 'BIANCO' } */
export function parseItemNumber(itemNumber: string, size: string): (ParsedSku & { base: string }) | null {
  const m = /^([A-Z0-9]+-[A-Z0-9]+)-(.+)$/.exec(norm(itemNumber));
  if (!m) return null;
  let detail = m[2];
  const s = norm(size).replace(/-/g, '');
  if (s && detail.endsWith(s) && detail.length > s.length + 3) detail = detail.slice(0, -s.length);
  else detail = detail.replace(SIZE_TAIL, '');
  if (detail.length < 4) return null;
  return { style: m[1], fabric: detail.slice(0, 3), colour: detail.slice(3), base: `${m[1]}-${detail}` };
}

export interface ShopifyIndex {
  byBarcode: Map<string, ShopifyProduct>;
  bySku: Map<string, ShopifyProduct>;
  bySeason: Map<string, ShopifyProduct>;
  byColour: Map<string, ShopifyProduct>;
}

export function buildIndex(products: ShopifyProduct[]): ShopifyIndex {
  const idx: ShopifyIndex = { byBarcode: new Map(), bySku: new Map(), bySeason: new Map(), byColour: new Map() };
  for (const p of products) {
    if (!p.images.length) continue;
    for (const b of p.barcodes) if (!idx.byBarcode.has(b)) idx.byBarcode.set(b, p);
    const k = norm(p.sku);
    if (k && !idx.bySku.has(k)) idx.bySku.set(k, p);
    const sku = parseShopifySku(p.sku);
    if (sku) {
      const season = `${wild(sku.style)}|${sku.fabric}|${sku.colour}`;
      if (!idx.bySeason.has(season)) idx.bySeason.set(season, p);
      const colour = `${sku.style}|${sku.colour}`;
      if (!idx.byColour.has(colour)) idx.byColour.set(colour, p);
    }
  }
  return idx;
}

/** 'CONG50-R300' → ['CONG50-R330'] (and back): same model in an aliased fabric code. */
export function fabricAliasStyles(style: string, aliases: Record<string, string> = FABRIC_ALIASES): string[] {
  const m = /^([A-Z0-9]+)-([A-Z0-9]+)$/.exec(style);
  if (!m) return [];
  const canon = aliases[m[2]] ?? m[2];
  const group = new Set([canon, ...Object.keys(aliases).filter(k => aliases[k] === canon)]);
  group.delete(m[2]);
  return [...group].map(f => `${m[1]}-${f}`);
}

export function matchVariant(v: IfxVariantInfo, idx: ShopifyIndex): { tier: Tier; product: ShopifyProduct } | null {
  const upc = v.upc.trim().replace(/^'/, '');
  if (upc && idx.byBarcode.has(upc)) return { tier: 'barcode', product: idx.byBarcode.get(upc)! };
  const parsed = v.itemNumber ? parseItemNumber(v.itemNumber, v.size) : null;
  if (parsed) {
    const bySku = idx.bySku.get(parsed.base);
    if (bySku) return { tier: 'sku', product: bySku };
    const bySeason = idx.bySeason.get(`${wild(parsed.style)}|${parsed.fabric}|${parsed.colour}`);
    if (bySeason) return { tier: 'season', product: bySeason };
  }
  const byColour = idx.byColour.get(`${norm(v.styleCode)}|${colourCode(v.color)}`);
  if (byColour) return { tier: 'colour', product: byColour };
  for (const alt of fabricAliasStyles(norm(v.styleCode))) {
    const p = idx.byColour.get(`${alt}|${colourCode(v.color)}`);
    if (p) return { tier: 'colour', product: p };
  }
  return null;
}

export interface ProductMatch { productKey: string; tier: Tier; product: ShopifyProduct }

/** One Shopify product per store product: best tier wins, then the most frequent hit. */
export function matchProducts(variants: IfxVariantInfo[], idx: ShopifyIndex): Map<string, ProductMatch> {
  const hits = new Map<string, Array<{ tier: Tier; product: ShopifyProduct }>>();
  for (const v of variants) {
    const m = matchVariant(v, idx);
    if (!m) continue;
    const list = hits.get(v.productKey) ?? [];
    list.push(m);
    hits.set(v.productKey, list);
  }
  const out = new Map<string, ProductMatch>();
  for (const [key, list] of hits) {
    const best = TIER_ORDER.find(t => list.some(h => h.tier === t))!;
    const counts = new Map<string, { n: number; product: ShopifyProduct }>();
    for (const h of list.filter(h => h.tier === best)) {
      const c = counts.get(h.product.handle) ?? { n: 0, product: h.product };
      c.n++;
      counts.set(h.product.handle, c);
    }
    const winner = [...counts.values()].sort((a, b) => b.n - a.n)[0].product;
    out.set(key, { productKey: key, tier: best, product: winner });
  }
  return out;
}

/** Shopify CDN resizes on the fly: serve ~1200px wide instead of the original. */
export function sizedImageUrl(url: string, width = 1200): string {
  if (!/cdn\.shopify\.com/.test(url)) return url;
  return url + (url.includes('?') ? '&' : '?') + `width=${width}`;
}
