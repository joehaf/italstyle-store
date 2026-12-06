/**
 * "3 x $119.99" on shirts: every 3 shirts in the cart cost $119.99 together (+ ITBMS).
 * Shirts are grouped from the most expensive down, so the customer always
 * gets the biggest saving; a group is only discounted when it costs more
 * than the promo price. Set `active: false` to switch it off everywhere.
 */
import { money } from './store';

export const SHIRT_PROMO = {
  active: true,
  collection: 'camisas',
  categories: ['Shirt'],
  qty: 3,
  price: 119.99,
  label: '3 x $119.99',
  banner: '3 camisas por $119.99',
};

export const promoFor = (category?: string | null) =>
  SHIRT_PROMO.active && !!category && SHIRT_PROMO.categories.includes(category) ? SHIRT_PROMO : null;
export const collectionPromo = (slug: string) =>
  SHIRT_PROMO.active && slug === SHIRT_PROMO.collection ? SHIRT_PROMO : null;

export interface PromoLine { category?: string | null; price: number; qty: number; /** already discounted (sale price) */ onSale?: boolean }
export interface PromoResult {
  units: number;          // shirts in the cart
  sets: number;           // full groups of 3
  discount: number;       // money off, ≥ 0
  hint: string | null;    // nudge towards the next full group
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** $119 rather than $119.00 for round prices. */
export const promoMoney = (n: number) => (Number.isInteger(n) ? `$${n}` : money(n));

export function applyShirtPromo(lines: PromoLine[]): PromoResult {
  const P = SHIRT_PROMO;
  const prices = lines.filter(l => promoFor(l.category))
    .flatMap(l => Array<number>(Math.max(0, l.qty)).fill(l.price))
    .sort((a, b) => b - a);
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
    const word = need === 1 ? 'camisa' : 'camisas';
    hint = more > 0
      ? `Añade ${need} ${word} más por solo ${money(more)} más · ${P.label}`
      : `Añade ${need} ${word} más y llévate las ${P.qty} por ${promoMoney(P.price)}`;
  }
  return { units: prices.length, sets, discount: round2(discount), hint };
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
  active: true,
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
  // Shirts used in 3 x $119.99 sets are already discounted: the most expensive
  // shirts go into the sets (same as applyShirtPromo), so those leave the pool.
  let inSets = applyShirtPromo(lines).sets * SHIRT_PROMO.qty;
  const units = lines
    .flatMap(l => Array.from({ length: Math.max(0, l.qty) }, () => ({ price: l.price, shirt: !!promoFor(l.category), onSale: !!l.onSale })))
    .sort((a, b) => b.price - a.price);
  const eligible: number[] = [];
  for (const u of units) {
    if (u.shirt && inSets > 0) { inSets--; continue; }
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
