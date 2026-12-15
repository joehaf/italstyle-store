'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CONSENT_KEY } from '@/lib/insights';
import { flush, insight, insightsOn, stopInsights } from '@/lib/insights-client';

/**
 * Page views and time on page for the first-party visit analytics: a page_view
 * when the address changes, and page_time with the seconds the page was really
 * visible (sent when leaving it, hiding the tab or closing the page).
 */
export function InsightsTracker() {
  const path = usePathname();
  const page = useRef<{ path: string; since: number | null } | null>(null);

  // Time on the page that's ending (only while visible).
  const endTime = () => {
    const cur = page.current;
    if (!cur || cur.since == null) return;
    const d = Date.now() - cur.since;
    cur.since = document.visibilityState === 'visible' ? Date.now() : null;
    if (d >= 500 && insightsOn()) insight('page_time', { p: cur.path, d });   // the page it belongs to, not the new one
  };

  useEffect(() => {
    if (!insightsOn()) { page.current = null; return; }
    if (page.current?.path === path) return;   // StrictMode's second run
    endTime();
    page.current = { path, since: document.visibilityState === 'visible' ? Date.now() : null };
    insight('page_view');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') { endTime(); flush(true); }
      else if (page.current) page.current.since = Date.now();
    };
    const onHide = () => { endTime(); flush(true); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

declare global { interface Window { dataLayer?: unknown[] } }

/** Google tags: no analytics or ads cookies for this visitor (consent mode). Queued if gtag isn't there yet. */
function denyGoogle() {
  window.dataLayer = window.dataLayer || [];
  // gtag() pushes its `arguments` object; do the same so it works before gtag.js loads.
  // eslint-disable-next-line prefer-rest-params
  const gtag = function (..._a: unknown[]) { window.dataLayer!.push(arguments); };
  gtag('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
}

/**
 * Short cookie notice (bottom of the screen) until the visitor answers.
 * "No medir mis visitas" turns off this site's own visit analytics and
 * Google's analytics and ads cookies for this browser.
 */
export function CookieNotice() {
  const path = usePathname();
  const [show, setShow] = useState(false);

  useEffect(() => {
    let choice: string | null = null;
    try { choice = localStorage.getItem(CONSENT_KEY); } catch { return; }
    if (choice === 'no') { denyGoogle(); return; }
    if (choice) return;
    const t = setTimeout(() => setShow(true), 0);
    return () => clearTimeout(t);
  }, []);

  if (!show || /^\/(admin|checkout)(\/|$)/.test(path)) return null;
  const answer = (v: 'ok' | 'no') => {
    try { localStorage.setItem(CONSENT_KEY, v); } catch { /* ignore */ }
    if (v === 'no') { stopInsights(); denyGoogle(); }
    setShow(false);
  };
  return (
    <div role="region" aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-3 bg-white p-4 text-[13px] leading-relaxed shadow-[0_4px_24px_rgba(0,0,0,0.18)] sm:left-auto sm:right-4 sm:max-w-[380px]">
      <p className="m-0">
        Usamos cookies para medir las visitas de forma anónima (sin nombres ni correos) y mejorar la tienda.{' '}
        <Link href="/ayuda/privacidad" className="underline underline-offset-2">Más información</Link>
      </p>
      <div className="flex items-center gap-4">
        <button onClick={() => answer('ok')} className="btn btn-dark !min-h-9 !px-5 !text-[11px]">Entendido</button>
        <button onClick={() => answer('no')} className="text-xs text-muted underline underline-offset-2">No medir mis visitas</button>
      </div>
    </div>
  );
}
