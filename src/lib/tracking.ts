/**
 * Google Tag Manager container (GTM-PQBPGQK3). Tags (GA4, Google Ads
 * conversions…) are configured in tagmanager.google.com; the site only loads
 * the container and pushes events to window.dataLayer.
 */
export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID?.trim() || 'GTM-PQBPGQK3';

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
