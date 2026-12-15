'use client';

import { insight } from '@/lib/insights-client';
import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useRef } from 'react';
import { track, useTrackOnce } from '@/lib/analytics';
import { GTM_ID, adsConversionArgs, enhancedUserData, gaItem, listParams, pushPurchaseOnce, whatsappLocation } from '@/lib/tracking';

/**
 * Google Analytics 4 (always on: page views, enhanced measurement and the
 * "purchase" event of paid orders). Google Ads conversions go through the
 * Google tag (see lib/tracking.ts); NEXT_PUBLIC_GOOGLE_ADS_ID / _PURCHASE_LABEL
 * would add a second, direct Ads conversion, so leave them unset.
 */
// GA4 web stream "danjohn" (https://www.danjohnpanama.com). The Measurement ID isn't secret; NEXT_PUBLIC_GA4_ID overrides it.
const GA4 = process.env.NEXT_PUBLIC_GA4_ID?.trim() || 'G-95NEQK71TD';
const ADS = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;
const LABEL = process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_LABEL;
export const trackingOn = !!(GA4 || ADS);

declare global { interface Window { gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] } }

/**
 * Google Tag Manager, loaded on every page from the root layout (Google's
 * official snippet: it also sends the gtm.start / gtm.js event the container
 * needs to fire "All Pages" tags). Plus a gtag() helper on the same dataLayer.
 */
export function GoogleTagManager() {
  if (!GTM_ID) return null;
  return (
    <>
      <Script id="gtm" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        window.gtag = window.gtag || gtag;
        gtag('js', new Date());
        (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
        var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
        j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
        })(window,document,'script','dataLayer','${GTM_ID}');
      `}</Script>
      <RouteChangeTracker />
      <ClickTracker />
    </>
  );
}

/** For browsers without JavaScript (Google's <noscript> part of the snippet), first thing in <body>. */
export function GoogleTagManagerNoScript() {
  if (!GTM_ID) return null;
  return (
    <noscript>
      <iframe src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`} height="0" width="0" style={{ display: 'none', visibility: 'hidden' }} title="gtm" />
    </noscript>
  );
}

/**
 * The site changes pages without reloading (Next.js), so Tag Manager's normal
 * page-view only sees the first page. Every later page change pushes
 * "virtual_page_view" (use a Custom Event trigger on it in Tag Manager; GA4's
 * enhanced measurement also counts these changes by itself).
 */
function RouteChangeTracker() {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }   // the first page view comes from gtm.js
    (window.dataLayer = window.dataLayer || []).push({
      event: 'virtual_page_view',
      page_path: pathname + window.location.search,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [pathname]);
  return null;
}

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

/**
 * Paid order: the Tag Manager "purchase" event (dataLayer, once per order), and
 * the direct GA4 / Google Ads tags if those IDs are set in Vercel.
 */
export function PurchaseEvent({ id, orderNumber, total, tax, shipping, items, email, phone }: {
  id: string; orderNumber: string; total: number; tax: number; shipping: number;
  items: Array<{ slug: string; sku: string; size: string; name: string; price: number; qty: number; category: string }>;
  /** Checkout email/phone, for Enhanced Conversions (normalized before sending). */
  email?: string; phone?: string;
}) {
  useEffect(() => {
    let store: Storage | null = null;
    try { store = window.localStorage; } catch { /* blocked */ }
    pushPurchaseOnce({ id, transactionId: orderNumber, total, tax, shipping, items: items.map(i => ({ sku: i.sku, name: i.name, price: i.price, qty: i.qty, size: i.size, category: i.category })) },
      (window.dataLayer = window.dataLayer || []), store);
  }, [id, orderNumber, total, tax, shipping, items]);

  // Google Ads "Purchase" conversion through the Google tag (GTM-PQBPGQK3), once per order.
  useEffect(() => {
    const key = `dj-adsconv-${id}`;
    try { if (localStorage.getItem(key)) return; } catch { /* ignore */ }
    let tries = 0;
    const send = () => {
      if (!window.gtag) { if (tries++ < 40) setTimeout(send, 250); return; }   // the tag loads after the page
      // Enhanced Conversions: the customer's email/phone (Google hashes them) before the conversion.
      const userData = enhancedUserData(email, phone);
      if (userData) window.gtag('set', 'user_data', userData);
      window.gtag(...adsConversionArgs({ transactionId: orderNumber, total }));
      try { localStorage.setItem(key, '1'); } catch { /* ignore */ }
    };
    send();
  }, [id, orderNumber, total, email, phone]);

  // First-party visit analytics: the visit ended in an order (once per order).
  useEffect(() => {
    const key = `dj-ins-${id}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { return; }
    insight('order_placed', { value: total });
  }, [id, total]);

  useEffect(() => {
    if (!trackingOn) return;
    const key = `dj-conv-${id}`;
    try { if (localStorage.getItem(key)) return; } catch { /* ignore */ }
    let tries = 0;
    const send = () => {
      if (!window.gtag) { if (tries++ < 20) setTimeout(send, 300); return; }
      if (GA4) window.gtag('event', 'purchase', {
        transaction_id: orderNumber, value: total, tax, shipping, currency: 'USD',
        items: items.map(i => gaItem({ sku: i.sku, name: i.name, price: i.price, qty: i.qty, size: i.size, category: i.category })),
      });
      if (ADS && LABEL) window.gtag('event', 'conversion', { send_to: `${ADS}/${LABEL}`, value: total, currency: 'USD', transaction_id: orderNumber });
      try { localStorage.setItem(key, '1'); } catch { /* ignore */ }
    };
    send();
  }, [id, orderNumber, total, tax, shipping, items]);
  return null;
}

/** Where the last "Guía de tallas" link was clicked (the guide page sends it with size_guide_open). */
let sizeGuideFrom: string | null = null;

/**
 * Clicks anywhere on the site, with one listener:
 *  - select_item: a product card link ([data-ga-item], inside a [data-ga-list-id] list),
 *  - whatsapp_click: any wa.me / WhatsApp link, with where it is (never the link: it can hold order details),
 *  - remembers where the size guide was opened from.
 */
function ClickTracker() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      const a = el?.closest('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute('href') ?? '';
      const region = (a.closest('[data-ga-region]') as HTMLElement | null)?.dataset.gaRegion ?? null;

      if (/^(https?:\/\/)?(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\b|^whatsapp:/i.test(href)) {
        track('whatsapp_click', { location: whatsappLocation(window.location.pathname, region) });
        return;
      }
      if (/^\/guia-de-tallas\b/.test(href)) {
        sizeGuideFrom = whatsappLocation(window.location.pathname, region);
        return;
      }
      const card = a.closest('[data-ga-item]') as HTMLElement | null;
      if (card && href.startsWith('/producto/')) {
        try {
          const item = JSON.parse(card.dataset.gaItem ?? '');
          const list = card.closest('[data-ga-list-id]') as HTMLElement | null;
          const id = list?.dataset.gaListId ?? 'otros';
          const name = list?.dataset.gaListName ?? 'Otros';
          const index = list ? [...list.querySelectorAll('[data-ga-item]')].indexOf(card) : undefined;
          track('select_item', listParams([gaItem(item, { id, name, index })], { id, name }));
        } catch { /* malformed data: skip */ }
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}

/** On the size guide page: size_guide_open, once per visit, with where it was opened from. */
export function SizeGuideEvent() {
  useTrackOnce('open', () => track('size_guide_open', { location: sizeGuideFrom ?? 'direct' }));
  useEffect(() => () => { sizeGuideFrom = null; }, []);
  return null;
}

/** A declined card payment (order page): checkout_error once per order. */
const declinedSent = new Set<string>();
export function PaymentDeclinedEvent({ id }: { id: string }) {
  useEffect(() => {
    if (declinedSent.has(id)) return;
    declinedSent.add(id);
    const key = `dj-declined-${id}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* still send for this view */ }
    track('checkout_error', { error_reason: 'payment_declined' });
  }, [id]);
  return null;
}
