'use client';

import { CONSENT_KEY, SESSION_COOKIE, SESSION_IDLE_MS, VISITOR_COOKIE, type InsightBatch, type InsightEvent, type InsightType, type Landing } from './insights';

/**
 * Browser side of the first-party visit analytics: anonymous ids in two
 * first-party cookies, events queued and sent in small batches to /api/e
 * (every few seconds, and when the page is hidden or closed). Off when the
 * visitor chose "No medir mis visitas", and on admin pages.
 */

const ID = /^[A-Za-z0-9-]{8,40}$/;
let queue: InsightEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let ids: { v: string; s: string } | null = null;
/** Sent with the first batch of a new visit: new browser or returning, and how it arrived. */
let start: { n: boolean; l: Landing } | null = null;
let loadedAt = 0;   // the first page view of this page load (document.referrer applies to it only)

export function insightsOn(): boolean {
  if (typeof window === 'undefined') return false;
  if (/^\/admin(\/|$)/.test(window.location.pathname)) return false;
  try { return window.localStorage.getItem(CONSENT_KEY) !== 'no'; } catch { return true; }
}

const rid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
const readCookie = (name: string) => document.cookie.split('; ').find(c => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
const setCookie = (name: string, value: string, seconds: number) => {
  document.cookie = `${name}=${value}; Max-Age=${seconds}; Path=/; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
};

/** How this visit arrived: referrer (first page of the page load only) and campaign tags. */
function landing(): Landing {
  const q = new URLSearchParams(window.location.search);
  const l: Landing = {};
  if (!loadedAt && document.referrer) l.ref = document.referrer.slice(0, 300);
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign'] as const) { const v = q.get(k); if (v) l[k] = v.slice(0, 80); }
  if (q.has('gclid') || q.has('gad_source') || q.has('wbraid') || q.has('gbraid')) l.gclid = true;
  if (q.has('fbclid')) l.fbclid = true;
  return l;
}

/** The visitor and visit ids; a new visit after 30 minutes without activity (the session cookie expires). */
function session(): { v: string; s: string } {
  let v = readCookie(VISITOR_COOKIE);
  const newVisitor = !ID.test(v);
  if (newVisitor) v = rid();
  setCookie(VISITOR_COOKIE, v, 400 * 86_400);
  let s = readCookie(SESSION_COOKIE);
  if (!ID.test(s)) {
    if (queue.length) flush(false);   // events of the previous visit go with its ids
    s = rid();
    start = { n: newVisitor, l: landing() };
  }
  setCookie(SESSION_COOKIE, s, SESSION_IDLE_MS / 1000);
  ids = { v, s };
  return ids;
}

/** Send what's queued: fetch normally, sendBeacon when the page is going away. */
export function flush(leaving: boolean) {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length || !ids) return;
  const batch: InsightBatch = { v: ids.v, s: ids.s, e: queue.slice(0, 30), ...(start ? { n: start.n, l: start.l } : {}) };
  queue = queue.slice(30);
  start = null;
  const body = JSON.stringify(batch);
  try {
    if (leaving && navigator.sendBeacon?.('/api/e', new Blob([body], { type: 'application/json' }))) { /* sent */ }
    else void fetch('/api/e', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => undefined);
  } catch { /* never break the page */ }
  if (queue.length) flush(leaving);
}

/** Record one event (on the current page unless `p` says otherwise). */
export function insight(t: InsightType, data: Omit<InsightEvent, 't'> = {}) {
  if (!insightsOn()) return;
  try {
    session();
    queue.push({ t, p: window.location.pathname, ...data });
    if (t === 'page_view') loadedAt = loadedAt || Date.now();
    if (queue.length >= 20 || t === 'order_placed') flush(false);
    else if (!timer) timer = setTimeout(() => flush(false), 4000);
  } catch { /* never break the page */ }
}

/** "No medir mis visitas": stop and forget the ids. */
export function stopInsights() {
  queue = [];
  ids = null;
  if (timer) { clearTimeout(timer); timer = null; }
  setCookie(VISITOR_COOKIE, '', 0);
  setCookie(SESSION_COOKIE, '', 0);
}
