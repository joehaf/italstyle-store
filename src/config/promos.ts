/**
 * "N x $X" bundles: every N matching items in the cart cost $X together (+ ITBMS).
 * Items are grouped from the most expensive down, so the customer always gets
 * the biggest saving; a group is only discounted when it costs more than the
 * bundle price. A bundle matches by category (all shirts) or by style code
 * (one model, any colour). Set `active: false` to switch one off everywhere.
 */
import { money } from './store';

export interface BundlePromo {
  id: string;
  active: boolean;
  /** InterFuerza categories that count (e.g. every Shirt)… */
  categories?: string[];
  /** …or specific style codes, any colour. */
  styles?: string[];
  /** Collection whose menu link and page show the label. */
  collection?: string;
  qty: number;
  price: number;
  label: string;
  banner: string;
  /** singular, plural, article: "camisa", "camisas", "las" */
  unit: [string, string, string];
  /** One or two sentences for the welcome pop-up. */
  detail?: string;
  /** Show the label as a red badge on the product cards. */
  cardBadge?: boolean;
}

export const SHIRT_PROMO: BundlePromo = {
  id: '3x119-camisas',
  active: true,
  collection: 'camisas',
  categories: ['Shirt'],
  qty: 3,
  price: 119.99,
  label: '3 x $119.99',
  banner: '3 camisas por $119.99',
  unit: ['camisa', 'camisas', 'las'],
};

export const TROUSER_PROMO: BundlePromo = {
  id: '2x99-chinos',
  active: true,
  styles: ['CPEP01-2600'],
  qty: 2,
  price: 99,
  label: '2 x $99',
  banner: '2 pantalones chinos por $99',
  unit: ['pantalón chino', 'pantalones chinos', 'los'],
  detail: 'Nuestro pantalón chino de algodón en 10 colores. Combina los que quieras: 2 por $99 + ITBMS.',
  cardBadge: true,
};

/** Style-specific bundles first, so they win over a category bundle. */
export const BUNDLE_PROMOS: BundlePromo[] = [TROUSER_PROMO, SHIRT_PROMO];

/**
 * The pop-up shown once per browser when someone enters the site (OK to close).
 * null = no pop-up. A new id shows it again to everyone.
 */
export const WELCOME_POPUP: { id: string; title: string; text: string; eyebrow?: string } | null = {
  id: 'envio-gratis-2026-12',
  eyebrow: 'Nuevo',
  title: 'Envío gratis en todos los pedidos',
  text: 'Entrega a domicilio sin costo dentro de la Ciudad de Panamá, sin compra mínima. También puedes retirar gratis en Multiplaza Pacific.',
};

const matches = (P: BundlePromo, category?: string | null, styleCode?: string | null) =>
  P.active && (
    (!!styleCode && !!P.styles?.includes(styleCode.toUpperCase())) ||
    (!!category && !!P.categories?.includes(category)));

export const promoFor = (category?: string | null, styleCode?: string | null) =>
  BUNDLE_PROMOS.find(P => matches(P, category, styleCode)) ?? null;
export const collectionPromo = (slug: string) =>
  BUNDLE_PROMOS.find(P => P.active && P.collection === slug) ?? null;

export interface PromoLine {
  category?: string | null;
  styleCode?: string | null;
  price: number;
  qty: number;
  /** already discounted (sale price) */
  onSale?: boolean;
}
export interface PromoResult {
  units: number;          // matching items in the cart
  sets: number;           // full groups
  discount: number;       // money off, ≥ 0
  hint: string | null;    // nudge towards the next full group
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** $119 rather than $119.00 for round prices. */
export const promoMoney = (n: number) => (Number.isInteger(n) ? `$${n}` : money(n));

/** Prices of the units that count for P (each line counts for the first bundle it matches), most expensive first. */
const unitsFor = (lines: PromoLine[], P: BundlePromo) => lines
  .filter(l => promoFor(l.category, l.styleCode) === P)
  .flatMap(l => Array<number>(Math.max(0, l.qty)).fill(l.price))
  .sort((a, b) => b - a);

export function applyPromo(lines: PromoLine[], P: BundlePromo): PromoResult {
  const prices = unitsFor(lines, P);
  const sets = Math.floor(prices.length / P.qty);
  let discount = 0;
  for (let s = 0; s < sets; s++) {
    const sum = prices.slice(s * P.qty, (s + 1) * P.qty).reduce((a, b) => a + b, 0);
    discount += Math.max(0, sum - P.price);
  }
  const rest = prices.slice(sets * P.qty);
  let hint: string | null = null;
  if (rest.length) {
    const need = P.qty - rest.length;
    const more = round2(P.price - rest.reduce((a, b) => a + b, 0));
    const word = need === 1 ? P.unit[0] : P.unit[1];
    hint = more > 0
      ? `Añade ${need} ${word} más por solo ${money(more)} más · ${P.label}`
      : `Añade ${need} ${word} más y llévate ${P.unit[2]} ${P.qty} por ${promoMoney(P.price)}`;
  }
  return { units: prices.length, sets, discount: round2(discount), hint };
}

export const applyShirtPromo = (lines: PromoLine[]) => applyPromo(lines, SHIRT_PROMO);

/** Every active bundle: total money off, and one result per bundle that has items in the cart. */
export function applyBundles(lines: PromoLine[]) {
  const results = BUNDLE_PROMOS.filter(P => P.active)
    .map(promo => ({ promo, ...applyPromo(lines, promo) }))
    .filter(r => r.units > 0);
  return { discount: round2(results.reduce((s, r) => s + r.discount, 0)), results };
}

// ─── 2nd item 50% off ───────────────────────────────────────────────────────

/**
 * "Compra 1 y llévate el 2.º al 50%": for every 2 items at full price, the
 * cheaper one is 50% off. Items are paired from the most expensive down
 * (1st with 2nd, 3rd with 4th…). Not for items already discounted: on sale,
 * or in a 3 x $119.99 shirt set. Optional dates (Panamá, YYYY-MM-DD, both
 * included) switch it on and off by themselves; `active: false` turns it off.
 */
export const BOGO_PROMO = {
  active: false,               // switched off: replaced by 2 x $99 on chinos
  id: 'bogo-50',               // change it to show the welcome pop-up again to everyone
  percent: 50,
  label: '2.º artículo al 50%',
  banner: 'Compra 1 y llévate el 2.º al 50%',
  detail: 'En artículos a precio regular, el de menor precio va al 50%. No aplica a artículos en oferta ni a camisas de la promoción 3 x $119.99.',
  startsOn: null as string | null,
  endsOn: null as string | null,
};

export function bogoOn(now = Date.now()): boolean {
  const P = BOGO_PROMO;
  if (!P.active) return false;
  if (P.startsOn && now < Date.parse(`${P.startsOn}T00:00:00-05:00`)) return false;
  if (P.endsOn && now > Date.parse(`${P.endsOn}T23:59:59-05:00`)) return false;
  return true;
}

export interface BogoResult { pairs: number; discount: number; hint: string | null }

export function applyBogo(lines: PromoLine[], now = Date.now()): BogoResult {
  if (!bogoOn(now)) return { pairs: 0, discount: 0, hint: null };
  // Items used in bundle sets (3 x $119.99…) are already discounted: the most
  // expensive ones go into the sets (same as applyPromo), so those leave the pool.
  const inSets = new Map(BUNDLE_PROMOS.map(P => [P, applyPromo(lines, P).sets * P.qty]));
  const units = lines
    .flatMap(l => Array.from({ length: Math.max(0, l.qty) }, () => ({ price: l.price, bundle: promoFor(l.category, l.styleCode), onSale: !!l.onSale })))
    .sort((a, b) => b.price - a.price);
  const eligible: number[] = [];
  for (const u of units) {
    const left = u.bundle ? inSets.get(u.bundle) ?? 0 : 0;
    if (u.bundle && left > 0) { inSets.set(u.bundle, left - 1); continue; }
    if (!u.onSale) eligible.push(u.price);
  }
  const pairs = Math.floor(eligible.length / 2);
  let discount = 0;
  // in cents, so half a cent rounds up exactly (half of $79.99 = $40.00)
  for (let i = 0; i < pairs; i++) discount += Math.round(Math.round(eligible[i * 2 + 1] * 100) * BOGO_PROMO.percent / 100) / 100;
  const hint = eligible.length % 2 === 1
    ? `Añade otro artículo a precio regular y el de menor precio va al ${BOGO_PROMO.percent}% · ${BOGO_PROMO.label}`
    : null;
  return { pairs, discount: round2(discount), hint };
}
