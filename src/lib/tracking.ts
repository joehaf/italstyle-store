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
export function adsConversionArgs(o: Pick<TrackedOrder, 'id' | 'total'>) {
  return ['event', 'conversion', { send_to: ADS_PURCHASE_SEND_TO, value: o.total, currency: 'USD', transaction_id: o.id }] as const;
}

export interface TrackedOrder {
  id: string; total: number; tax: number; shipping: number;
  items: Array<{ sku: string; name: string; price: number; qty: number; size?: string; category?: string }>;
}

/** GA4 ecommerce "purchase" event as Tag Manager expects it. */
export function purchaseEvent(o: TrackedOrder) {
  return {
    event: 'purchase',
    ecommerce: {
      transaction_id: o.id,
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
