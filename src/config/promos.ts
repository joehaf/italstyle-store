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

export interface PromoLine { category?: string | null; price: number; qty: number }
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
