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
 * A new id shows it again to everyone. While the Christmas combo runs it leads
 * the pop-up; after its last day the free-delivery one comes back by itself.
 */
export interface WelcomePopup {
  id: string; title: string; text: string; eyebrow?: string;
  /** A second offer in the same box, under a line. */
  extra?: { title: string; text: string };
}

export const FREE_DELIVERY_POPUP: WelcomePopup = {
  id: 'envio-gratis-150-2026-12',
  eyebrow: 'Envíos',
  title: 'Envío gratis desde $150',
  text: 'Entrega a domicilio en la Ciudad de Panamá por $5, gratis en compras desde $150 (antes de ITBMS). También puedes retirar gratis en Multiplaza Pacific.',
};

export const CHRISTMAS_POPUP: WelcomePopup = {
  id: 'navidad-combo-envio-2026-12',
  eyebrow: 'Promoción de Navidad',
  title: 'Camisa + corbata + pañuelo por $90',
  text: 'Elige cualquier camisa, corbata y pañuelo de bolsillo y llévate los 3 por $90 + ITBMS. El descuento se aplica solo en el carrito.',
  extra: {
    title: 'Envío gratis desde $150',
    text: 'Entrega a domicilio en la Ciudad de Panamá por $5, gratis en compras desde $150 (antes de ITBMS). También puedes retirar gratis en Multiplaza Pacific.',
  },
};

/** null = no pop-up. */
export const welcomePopup = (now = Date.now()): WelcomePopup | null => (comboOn(now) ? CHRISTMAS_POPUP : FREE_DELIVERY_POPUP);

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

// ─── Christmas combo: 1 shirt + 1 tie + 1 pochette for $90 ─────────────────

/**
 * One item from each part makes a combo at a fixed price (+ ITBMS). A unit in
 * a combo never counts for another promotion (a combo shirt is not one of the
 * 3 x $119.99), and the cart always takes the split that is cheapest for the
 * customer. Optional dates (Panamá, YYYY-MM-DD, both included) switch it on
 * and off by themselves; `active: false` turns it off everywhere.
 */
export interface ComboPromo {
  id: string;
  active: boolean;
  /** Categories for each part, and how to ask for it ("una corbata"). */
  parts: { categories: string[]; one: string }[];
  price: number;
  label: string;
  banner: string;
  unit: [string, string, string];
  startsOn: string | null;
  endsOn: string | null;
}

export const CHRISTMAS_COMBO: ComboPromo = {
  id: 'combo-navidad-90',
  active: true,
  parts: [
    { categories: ['Shirt'], one: 'una camisa' },
    { categories: ['Tie'], one: 'una corbata' },
    { categories: ['Pochette'], one: 'un pañuelo de bolsillo' },
  ],
  price: 90,
  label: 'Combo Navidad $90',
  banner: 'Navidad: camisa + corbata + pañuelo por $90',
  unit: ['combo', 'combos', 'los'],
  startsOn: null,
  endsOn: '2026-12-24',        // last day, Panamá time
};

const inDates = (startsOn: string | null, endsOn: string | null, now: number) =>
  !(startsOn && now < Date.parse(`${startsOn}T00:00:00-05:00`)) &&
  !(endsOn && now > Date.parse(`${endsOn}T23:59:59-05:00`));

export const comboOn = (now = Date.now()) =>
  CHRISTMAS_COMBO.active && inDates(CHRISTMAS_COMBO.startsOn, CHRISTMAS_COMBO.endsOn, now);

/** The combo when this category is one of its parts (shirts, ties, pochettes). */
export const comboFor = (category?: string | null, now = Date.now()) =>
  !!category && comboOn(now) && CHRISTMAS_COMBO.parts.some(p => p.categories.includes(category)) ? CHRISTMAS_COMBO : null;

type Unit = { line: number; price: number };

/** Units of each part, most expensive first. */
const comboPools = (lines: PromoLine[]): Unit[][] =>
  CHRISTMAS_COMBO.parts.map(part => lines
    .flatMap((l, line) => part.categories.includes(l.category ?? '')
      ? Array.from({ length: Math.max(0, l.qty) }, () => ({ line, price: l.price }))
      : [])
    .sort((a, b) => b.price - a.price));

/** Take k combos (most expensive units first): money off and the lines left for the other promotions. */
function takeCombos(lines: PromoLine[], pools: Unit[][], k: number) {
  const used = lines.map(() => 0);
  let discount = 0;
  for (let s = 0; s < k; s++) {
    const set = pools.map(p => p[s]);
    discount += set.reduce((a, u) => a + u.price, 0) - CHRISTMAS_COMBO.price;
    for (const u of set) used[u.line]++;
  }
  const rest = lines.map((l, i) => ({ ...l, qty: l.qty - used[i] })).filter(l => l.qty > 0);
  return { discount: round2(discount), rest };
}

const bundlesOn = (lines: PromoLine[]) => BUNDLE_PROMOS.filter(P => P.active)
  .map(promo => ({ promo, ...applyPromo(lines, promo) }));

/** How many combos to make so the customer pays the least, and what is left. */
function splitCombos(lines: PromoLine[], now = Date.now()) {
  const pools = comboPools(lines);
  let most = comboOn(now) ? Math.min(...pools.map(p => p.length)) : 0;
  // only combos that cost less than the items separately (pools are sorted, so stop at the first that doesn't)
  for (let s = 0; s < most; s++) {
    if (pools.reduce((a, p) => a + p[s].price, 0) <= CHRISTMAS_COMBO.price) { most = s; break; }
  }
  let best = { sets: 0, ...takeCombos(lines, pools, 0), total: -1 };
  for (let k = 0; k <= most; k++) {
    const taken = takeCombos(lines, pools, k);
    const total = taken.discount + bundlesOn(taken.rest).reduce((a, r) => a + r.discount, 0);
    // equal saving: more combos (it is the featured promotion)
    if (total >= best.total - 0.001) best = { sets: k, ...taken, total };
  }
  return { ...best, pools };
}

/** Every active promotion: total money off, and one result per promotion that has items in the cart. */
export function applyBundles(lines: PromoLine[], now = Date.now()) {
  const split = splitCombos(lines, now);
  const bundles = bundlesOn(split.rest).filter(r => r.units > 0);
  const results: Array<{ promo: BundlePromo | ComboPromo } & PromoResult> = [];
  if (comboOn(now)) {
    const C = CHRISTMAS_COMBO;
    // units of each part not in a combo nor in another promotion's set
    const free = C.parts.map((part, i) => split.pools[i].length - split.sets - bundles
      .filter(r => r.promo.categories?.some(c => part.categories.includes(c)))
      .reduce((a, r) => a + r.sets * r.promo.qty, 0));
    // Nudge when there is a tie or pochette (a part no other promotion covers) waiting for its combo.
    const waiting = C.parts.some((part, i) => free[i] > 0 && !BUNDLE_PROMOS.some(P => P.active && P.categories?.some(c => part.categories.includes(c))));
    const missing = C.parts.filter((_, i) => free[i] <= 0).map(p => p.one);
    const hint = waiting && missing.length
      ? `Añade ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} y ${missing[missing.length - 1]}` : missing[0]} y llévate camisa + corbata + pañuelo por ${promoMoney(C.price)} · ${C.label}`
      : null;
    const units = split.pools.reduce((a, p) => a + p.length, 0);
    if (split.sets > 0 || hint) results.push({ promo: C, units, sets: split.sets, discount: split.discount, hint });
  }
  results.push(...bundles);
  return { discount: round2(results.reduce((s, r) => s + r.discount, 0)), results };
}

/** "Promoción 3 x $119.99 en camisas", "Promoción Combo Navidad $90". */
export const promoLine = (promo: BundlePromo | ComboPromo) =>
  'parts' in promo ? `Promoción ${promo.label}` : `Promoción ${promo.label} en ${promo.unit[1]}`;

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
  return P.active && inDates(P.startsOn, P.endsOn, now);
}

export interface BogoResult { pairs: number; discount: number; hint: string | null }

export function applyBogo(lines: PromoLine[], now = Date.now()): BogoResult {
  if (!bogoOn(now)) return { pairs: 0, discount: 0, hint: null };
  // Items used in bundle sets (3 x $119.99…) are already discounted: the most
  // expensive ones go into the sets (same as applyPromo), so those leave the pool.
  // Combo units are out too.
  const { rest } = splitCombos(lines, now);
  const inSets = new Map(BUNDLE_PROMOS.map(P => [P, applyPromo(rest, P).sets * P.qty]));
  const units = rest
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
