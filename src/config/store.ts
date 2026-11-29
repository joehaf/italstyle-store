/**
 * Store details shown on the website. Every value in [BRACKETS] in the design
 * lives here. Fill these in and push; nothing else needs to change.
 * Values still in [BRACKETS] are shown as-is so they're easy to spot.
 */
export const STORE = {
  brand: 'Dan John',
  /** First message in the announcement bar. */
  season: 'Nueva colección FW 26–27',
  /** Legal name for the footer, e.g. "Italstyle, S.A." */
  legalName: '[RAZÓN SOCIAL]',
  /**
   * WhatsApp number in international format, digits only, e.g. '5076XXXXXXX'.
   * Empty = the WhatsApp buttons open WhatsApp and let the customer pick the contact.
   */
  whatsapp: '',
  /** Free shipping from this amount (USD). null hides the promise everywhere. */
  freeShippingFrom: null as number | null,
  store: {
    name: '[NOMBRE DEL CENTRO COMERCIAL]',
    unit: '[LOCAL]',
    city: 'Ciudad de Panamá',
    hours: '[HORARIO]',
    /** Google Maps link for "Cómo llegar". Empty hides the button. */
    mapsUrl: '',
    /** InterFuerza bodega name of the shop, for "Disponible en tienda". */
    bodega: 'BodegaMultiplaza',
  },
  social: {
    instagram: '',
    tiktok: '',
    facebook: '',
  },
  /** Payment methods shown in the footer. */
  payments: ['VISA', 'MC', 'AMEX', 'YAPPY'],
  /** Products created in InterFuerza within this many days get the "Nuevo" badge. */
  newForDays: 45,
} as const;

export function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

export function freeShippingText(): string | null {
  return STORE.freeShippingFrom != null ? `Envío gratis desde ${money(STORE.freeShippingFrom)}` : null;
}

export function whatsappUrl(text: string): string {
  const base = STORE.whatsapp ? `https://wa.me/${STORE.whatsapp}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}
