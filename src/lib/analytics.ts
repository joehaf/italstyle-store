'use client';

import { useEffect, useRef } from 'react';

/**
 * GA4 funnel events from the browser, sent the same way as "purchase":
 *  - a dataLayer push for Tag Manager ({ ecommerce: null } then { event, ecommerce }),
 *  - one gtag('event') for GA4 G-95NEQK71TD (the Google tag sends it once).
 * Never pass personal data (names, emails, phones, addresses, card details) here.
 */

declare global { interface Window { gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] } }

/** gtag loads after the page; queue the call until it's there (max ~10 s). */
function whenGtag(fn: (g: NonNullable<Window['gtag']>) => void, tries = 0) {
  if (window.gtag) { fn(window.gtag); return; }
  if (tries < 40) setTimeout(() => whenGtag(fn, tries + 1), 250);
}

export function track(name: string, params: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  const dl = (window.dataLayer = window.dataLayer || []);
  if (Array.isArray(params.items)) {
    dl.push({ ecommerce: null });   // clear the previous ecommerce object (Google's recommendation)
    dl.push({ event: name, ecommerce: params });
  } else {
    dl.push({ event: name, ...params });
  }
  whenGtag(g => g('event', name, params));
}

/**
 * Run `send` once per distinct `key` for this mounted component: React's
 * StrictMode double effects and re-renders don't send twice; a null key waits.
 */
export function useTrackOnce(key: string | null, send: () => void) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (key == null || last.current === key) return;
    last.current = key;
    send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
