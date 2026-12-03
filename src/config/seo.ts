/**
 * What Google shows for each page (title + description), written around what
 * people in Panamá search ("trajes para hombre panamá", "esmoquin", "camisas de
 * vestir"…). Edit freely; keep titles under ~60 characters and descriptions
 * under ~160.
 */
import { STORE } from './store';

export const HOME_SEO = {
  title: `${STORE.brand} Panamá · Trajes, sacos y camisas para hombre`,
  description: `Tienda oficial ${STORE.brand} en Panamá: trajes, esmóquines, sacos, camisas de vestir y accesorios de sastrería italiana. Multiplaza Pacific y envío en Ciudad de Panamá.`,
};

const near = `Tienda en ${STORE.store.name} y envío en ${STORE.shippingArea}.`;

export const COLLECTION_SEO: Record<string, { title: string; description: string }> = {
  trajes: { title: 'Trajes para hombre en Panamá', description: `Trajes de hombre ${STORE.brand}: trajes modulares slim y regular (saco y pantalón por separado), esmóquines y trajes de vestir. ${near}` },
  ceremonia: { title: 'Esmoquin y trajes de gala en Panamá', description: `Esmóquines negros y azules, camisa de esmoquin, corbatines y tirantes ${STORE.brand} para bodas, graduaciones y galas. ${near}` },
  blazers: { title: 'Sacos y blazers para hombre en Panamá', description: `Sacos y blazers ${STORE.brand} de sastrería italiana: cruzados, de lino, de punto y elásticos. ${near}` },
  camisas: { title: 'Camisas de vestir para hombre en Panamá', description: `Camisas de vestir ${STORE.brand}: blancas, celestes, oxford, de lino y slim fit. 3 camisas por $119.99. ${near}` },
  knitwear: { title: 'Suéteres y punto para hombre en Panamá', description: `Suéteres, cárdigans y polos de punto ${STORE.brand}. ${near}` },
  pantalones: { title: 'Pantalones de vestir y chinos para hombre', description: `Pantalones de vestir, chinos y bermudas ${STORE.brand} en Panamá. ${near}` },
  outerwear: { title: 'Chaquetas y abrigos para hombre en Panamá', description: `Chaquetas, bombers, sobrecamisas y abrigos ${STORE.brand}. ${near}` },
  gilets: { title: 'Chalecos para hombre en Panamá', description: `Chalecos de traje y gilets ${STORE.brand}. ${near}` },
  't-shirts': { title: 'Camisetas para hombre en Panamá', description: `Camisetas ${STORE.brand} de algodón: básicas, de piqué y de lino. ${near}` },
  polos: { title: 'Polos para hombre en Panamá', description: `Polos ${STORE.brand} de piqué y de punto. ${near}` },
  swimwear: { title: 'Trajes de baño para hombre en Panamá', description: `Trajes de baño ${STORE.brand}. ${near}` },
  zapatos: { title: 'Zapatos y mocasines para hombre en Panamá', description: `Zapatos de vestir, mocasines y tenis ${STORE.brand}. ${near}` },
  'corbatas-y-panuelos': { title: 'Corbatas, corbatines y pañuelos en Panamá', description: `Corbatas, corbatines y pañuelos de bolsillo ${STORE.brand}. ${near}` },
  'cinturones-y-tirantes': { title: 'Cinturones y tirantes para hombre en Panamá', description: `Cinturones de cuero y tirantes ${STORE.brand}. ${near}` },
  rebajas: { title: 'Rebajas en ropa de hombre', description: `Ofertas ${STORE.brand} en Panamá en trajes, sacos, camisas y accesorios. ${near}` },
  nuevos: { title: 'Nuevos ingresos · Ropa de hombre', description: `Lo nuevo de ${STORE.brand} en Panamá. ${near}` },
};

/** Google Merchant Center product category, by our category. */
export const GOOGLE_CATEGORY: Record<string, string> = {
  Suit: 'Apparel & Accessories > Clothing > Suits',
  'Modular Jacket': 'Apparel & Accessories > Clothing > Suits', 'Modular Pants': 'Apparel & Accessories > Clothing > Suits',
  'Modular Vest': 'Apparel & Accessories > Clothing > Suits', 'Modular Waistcoat': 'Apparel & Accessories > Clothing > Suits',
  Blazer: 'Apparel & Accessories > Clothing > Outerwear > Coats & Jackets', Outerwear: 'Apparel & Accessories > Clothing > Outerwear > Coats & Jackets',
  Vest: 'Apparel & Accessories > Clothing > Outerwear > Vests', Gilet: 'Apparel & Accessories > Clothing > Outerwear > Vests',
  Shirt: 'Apparel & Accessories > Clothing > Shirts & Tops', 'T-Shirt': 'Apparel & Accessories > Clothing > Shirts & Tops',
  Polo: 'Apparel & Accessories > Clothing > Shirts & Tops', Knitwear: 'Apparel & Accessories > Clothing > Shirts & Tops',
  'Knitwear S/S': 'Apparel & Accessories > Clothing > Shirts & Tops', Sweatshirt: 'Apparel & Accessories > Clothing > Shirts & Tops',
  Trousers: 'Apparel & Accessories > Clothing > Pants', Bermuda: 'Apparel & Accessories > Clothing > Shorts', Short: 'Apparel & Accessories > Clothing > Shorts',
  Swimwear: 'Apparel & Accessories > Clothing > Swimwear', Swimsuit: 'Apparel & Accessories > Clothing > Swimwear',
  Shoes: 'Apparel & Accessories > Shoes',
  Tie: 'Apparel & Accessories > Clothing Accessories > Neckties', 'Bow Tie': 'Apparel & Accessories > Clothing Accessories > Neckties',
  Belt: 'Apparel & Accessories > Clothing Accessories > Belts', Braces: 'Apparel & Accessories > Clothing Accessories > Suspenders',
  Suspenders: 'Apparel & Accessories > Clothing Accessories > Suspenders',
  Sunglasses: 'Apparel & Accessories > Clothing Accessories > Sunglasses', Eyewear: 'Apparel & Accessories > Clothing Accessories > Sunglasses',
  Socks: 'Apparel & Accessories > Clothing > Underwear & Socks > Socks', Underwear: 'Apparel & Accessories > Clothing > Underwear & Socks',
  Pochette: 'Apparel & Accessories > Clothing Accessories', Scarf: 'Apparel & Accessories > Clothing Accessories', Hat: 'Apparel & Accessories > Clothing Accessories',
  Bag: 'Apparel & Accessories > Handbags, Wallets & Cases', 'Clutch Bag': 'Apparel & Accessories > Handbags, Wallets & Cases', Wallet: 'Apparel & Accessories > Handbags, Wallets & Cases',
  Bracelet: 'Apparel & Accessories > Jewelry', Cufflinks: 'Apparel & Accessories > Jewelry',
};

/** Opening hours for Google (must match STORE.store.hours). */
export const OPENING_HOURS = [
  { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '10:00', closes: '20:00' },
  { days: ['Saturday'], opens: '10:00', closes: '21:00' },
  { days: ['Sunday'], opens: '11:00', closes: '19:00' },
];

// ─── Shipping and returns, as structured data (product pages, feed, store) ───
// From /ayuda/envios and /ayuda/cambios-y-devoluciones. No delivery times:
// we don't publish any.

/** Home delivery in Ciudad de Panamá: $5, free from $150 (before ITBMS). */
export function shippingCost(priceBeforeTax: number): number {
  const free = STORE.freeShippingFrom;
  return free != null && priceBeforeTax >= free ? 0 : STORE.shippingFee ?? 0;
}

export function shippingDetailsJsonLd(priceBeforeTax: number) {
  return {
    '@type': 'OfferShippingDetails',
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'PA' },
    shippingRate: { '@type': 'MonetaryAmount', value: shippingCost(priceBeforeTax).toFixed(2), currency: 'USD' },
  };
}

/** Not exchangeable for hygiene reasons. */
const NO_RETURNS = new Set(['Swimwear', 'Swimsuit', 'Underwear', 'Socks']);

/** Free exchange of size/colour within 15 days, in store or at home; no cash refunds (defects aside). */
export function returnPolicyJsonLd(category?: string) {
  if (category && NO_RETURNS.has(category)) {
    return { '@type': 'MerchantReturnPolicy', applicableCountry: 'PA', returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted' };
  }
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'PA',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: STORE.exchangeDays,
    returnFees: 'https://schema.org/FreeReturn',
    returnMethod: 'https://schema.org/ReturnInStore',
    refundType: 'https://schema.org/ExchangeRefund',
  };
}
