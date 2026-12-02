'use client';

import Script from 'next/script';
import { useEffect } from 'react';

/**
 * Google Analytics 4 and Google Ads tags. Off until the IDs are set in Vercel:
 *   NEXT_PUBLIC_GA4_ID                     G-XXXXXXXXXX
 *   NEXT_PUBLIC_GOOGLE_ADS_ID              AW-XXXXXXXXXX
 *   NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_LABEL  label of the "Compra" conversion
 * (then redeploy). The privacy page mentions these cookies when they're on.
 */
const GA4 = process.env.NEXT_PUBLIC_GA4_ID;
const ADS = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;
const LABEL = process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_LABEL;
export const trackingOn = !!(GA4 || ADS);

declare global { interface Window { gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] } }

export function Analytics() {
  if (!trackingOn) return null;
  const first = GA4 || ADS;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${first}`} strategy="afterInteractive" />
      <Script id="gtag-init" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        window.gtag = gtag;
        gtag('js', new Date());
        ${GA4 ? `gtag('config', '${GA4}');` : ''}
        ${ADS ? `gtag('config', '${ADS}');` : ''}
      `}</Script>
    </>
  );
}

/** Paid order: GA4 "purchase" + Google Ads conversion, once per order. */
export function PurchaseEvent({ id, total, tax, shipping, items }: {
  id: string; total: number; tax: number; shipping: number;
  items: Array<{ slug: string; name: string; price: number; qty: number; category: string }>;
}) {
  useEffect(() => {
    if (!trackingOn) return;
    const key = `dj-conv-${id}`;
    try { if (localStorage.getItem(key)) return; } catch { /* ignore */ }
    let tries = 0;
    const send = () => {
      if (!window.gtag) { if (tries++ < 20) setTimeout(send, 300); return; }
      if (GA4) window.gtag('event', 'purchase', {
        transaction_id: id, value: total, tax, shipping, currency: 'USD',
        items: items.map(i => ({ item_id: i.slug, item_name: i.name, price: i.price, quantity: i.qty, item_category: i.category })),
      });
      if (ADS && LABEL) window.gtag('event', 'conversion', { send_to: `${ADS}/${LABEL}`, value: total, currency: 'USD', transaction_id: id });
      try { localStorage.setItem(key, '1'); } catch { /* ignore */ }
    };
    send();
  }, [id, total, tax, shipping, items]);
  return null;
}
