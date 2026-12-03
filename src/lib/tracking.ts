/**
 * The site's Google tag, GTM-PQBPGQK3 (created and managed in Google Ads, so it
 * doesn't appear in tagmanager.google.com). The site loads it on every page and
 * pushes events to window.dataLayer: page changes and a GA4-style "purchase".
 */
export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID?.trim() || 'GTM-PQBPGQK3';

/**
 * GTM-PQBPGQK3 is the Google tag created by Google Ads (it carries
 * AW-18607926575), so the "Purchase" conversion is sent straight from the
 * site with gtag — no Tag Manager setup needed. send_to = ID/label from
 * Google Ads → Purchase → event snippet.
 */
export const ADS_PURCHASE_SEND_TO = process.env.NEXT_PUBLIC_GOOGLE_ADS_SEND_TO?.trim() || 'AW-18607926575/mQq4CIajtcMdEK_a-ahF';

/** The Google Ads conversion call for a paid order (gtag('event', 'conversion', …) arguments). */
export function adsConversionArgs(o: Pick<TrackedOrder, 'transactionId' | 'total'>) {
  return ['event', 'conversion', { send_to: ADS_PURCHASE_SEND_TO, value: o.total, currency: 'USD', transaction_id: o.transactionId }] as const;
}

/** Email as Google wants it for Enhanced Conversions: trimmed, lowercase. */
export function normalizeEmail(raw: string | null | undefined): string | null {
  const e = (raw ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

/** Phone in E.164: Panamá numbers (7–8 digits, or with 507) → +507…; other "+…" numbers kept. */
export function normalizePhone(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim();
  const d = s.replace(/\D/g, '');
  if (!d) return null;
  if (d.length === 7 || d.length === 8) return `+507${d}`;
  if (d.startsWith('507') && (d.length === 10 || d.length === 11)) return `+${d}`;
  if (s.startsWith('+') && d.length >= 8 && d.length <= 15) return `+${d}`;
  return null;
}

/** gtag('set', 'user_data', …) payload for Enhanced Conversions, or null when there's nothing usable. */
export function enhancedUserData(email?: string | null, phone?: string | null) {
  const e = normalizeEmail(email), p = normalizePhone(phone);
  if (!e && !p) return null;
  return { ...(e ? { email: e } : {}), ...(p ? { phone_number: p } : {}) };
}

export interface TrackedOrder {
  /** Internal order id: only used so each order is sent once. */
  id: string;
  /** The order number customers and staff see (DJ-1001): the transaction_id everywhere. */
  transactionId: string;
  total: number; tax: number; shipping: number;
  items: Array<{ sku: string; name: string; price: number; qty: number; size?: string; category?: string }>;
}

/** GA4 ecommerce "purchase" event as Tag Manager expects it. */
export function purchaseEvent(o: TrackedOrder) {
  return {
    event: 'purchase',
    ecommerce: {
      transaction_id: o.transactionId,
      value: o.total,
      tax: o.tax,
      shipping: o.shipping,
      currency: 'USD',
      items: o.items.map(i => ({
        item_id: i.sku, item_name: i.name, price: i.price, quantity: i.qty,
        ...(i.size ? { item_variant: i.size } : {}), ...(i.category ? { item_category: i.category } : {}),
      })),
    },
  };
}

interface KeyStore { getItem(k: string): string | null; setItem(k: string, v: string): void }

/**
 * Push the purchase once per order: a reload, or coming back to the page, does
 * nothing. Returns whether it pushed.
 */
export function pushPurchaseOnce(o: TrackedOrder, dataLayer: unknown[], store: KeyStore | null): boolean {
  const key = `dj-purchase-${o.id}`;
  try { if (store?.getItem(key)) return false; } catch { /* storage blocked: still push once for this view */ }
  dataLayer.push({ ecommerce: null });   // clear the previous ecommerce object (Google's recommendation)
  dataLayer.push(purchaseEvent(o));
  try { store?.setItem(key, '1'); } catch { /* ignore */ }
  return true;
}
