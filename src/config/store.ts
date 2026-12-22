/**
 * Store details shown on the website. Every value in [BRACKETS] in the design
 * lives here. Fill these in and push; nothing else needs to change.
 * Values still in [BRACKETS] are shown as-is so they're easy to spot.
 */
export const STORE = {
  brand: 'Dan John',
  /** First message in the announcement bar. */
  season: 'Nueva colección FW 26–27',
  /** Legal name for the footer, e.g. "Italstyle, S.A.". Empty shows "Dan John Panamá". */
  legalName: '',
  /**
   * WhatsApp number in international format, digits only, e.g. '5076XXXXXXX'.
   * Empty = the WhatsApp buttons open WhatsApp and let the customer pick the contact.
   */
  whatsapp: '50768839262',
  /**
   * Free home delivery (within shippingArea) from this amount (USD).
   * 0 = free on every order. null = never free (hides the promise everywhere).
   */
  freeShippingFrom: 150 as number | null,
  /**
   * Home delivery cost (USD) below freeShippingFrom.
   * null = below that amount, card orders are pickup-only (WhatsApp still works).
   */
  shippingFee: 5 as number | null,
  /** ITBMS (sales tax) added on top of the prices from InterFuerza, on the products (not on delivery). */
  itbms: 0.07,
  /** Days to exchange a purchase (shown in the returns policy). */
  exchangeDays: 15,
  /** Where home delivery is available. */
  shippingArea: 'Ciudad de Panamá',
  store: {
    name: 'Multiplaza Pacific',
    unit: 'Segundo piso, al lado de Crocs',
    city: 'Ciudad de Panamá',
    /** Opening hours, e.g. 'Lunes a sábado 10:00–20:00 · Domingo 11:00–19:00'. Empty hides the line. */
    hours: 'Lunes a viernes 10:00–20:00 · Sábado 10:00–21:00 · Domingo 11:00–19:00',
    /** Google Maps link for "Cómo llegar". Replace with the store's own Maps link when available. */
    mapsUrl: 'https://share.google/IdTGioRMKVLwOnpvE',
    /** InterFuerza bodega name of the shop, for "Disponible en tienda". */
    bodega: 'BodegaMultiplaza',
  },
  social: {
    instagram: 'https://www.instagram.com/danjohn.pty',
    tiktok: '',
    facebook: '',
  },
  /** Payment methods shown in the footer. */
  payments: ['VISA', 'MC', 'AMEX', 'YAPPY'],
  /** Products created in InterFuerza within this many days get the "Nuevo" badge. */
  newForDays: 45,
} as const;

/** "Multiplaza Pacific, Segundo piso, al lado de Crocs, Ciudad de Panamá." */
export function storeAddress(): string {
  return [STORE.store.name, STORE.store.unit, STORE.store.city].filter(Boolean).join(', ') + '.';
}

export function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

/**
 * How much more (after discounts, before ITBMS) for free home delivery; 0 = already free.
 * null = no threshold to show (free for all, or never free).
 */
export function freeShippingLeft(afterDiscount: number): number | null {
  const free = STORE.freeShippingFrom;
  if (!free) return null;
  return Math.max(0, Math.round((free - afterDiscount) * 100) / 100);
}

/** $150 rather than $150.00 for round amounts. */
export const wholeMoney = (n: number) => (Number.isInteger(n) ? `$${n}` : money(n));

/** Home delivery is free on every order (within shippingArea). */
export const freeDeliveryForAll = (): boolean => STORE.freeShippingFrom === 0;

export function freeShippingText(): string | null {
  if (freeDeliveryForAll()) return `Envío gratis en ${STORE.shippingArea}`;
  return STORE.freeShippingFrom != null ? `Envío gratis desde ${wholeMoney(STORE.freeShippingFrom)}` : null;
}

/** What home delivery costs, in words: "gratis en todos los pedidos" or "$5.00, gratis en compras desde $150 (antes de ITBMS)". */
export function deliveryPriceText(): string {
  if (freeDeliveryForAll()) return 'gratis en todos los pedidos';
  const fee = STORE.shippingFee != null ? money(STORE.shippingFee) : 'con costo';
  return STORE.freeShippingFrom ? `${fee}, gratis en compras desde $${STORE.freeShippingFrom} (antes de ITBMS)` : fee;
}

export function whatsappUrl(text: string): string {
  const base = STORE.whatsapp ? `https://wa.me/${STORE.whatsapp}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

/** ITBMS on an amount (products after discounts), rounded to cents. */
export function itbmsOf(amount: number): number {
  return Math.round(amount * STORE.itbms * 100) / 100;
}

/** Price with ITBMS included (what Google shows in ads and listings). */
export function withItbms(price: number): number {
  return Math.round(price * (1 + STORE.itbms) * 100) / 100;
}
