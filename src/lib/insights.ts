/**
 * First-party visit analytics (admin → Analítica): the rules shared by the
 * browser tracker (components/Insights.tsx), the collector (/api/e) and tests.
 * Anonymous only: random ids, page paths, products, sizes, amounts, the traffic
 * source, device and city-level location. Never names, emails, phones or addresses.
 */

export const EVENT_TYPES = ['page_view', 'page_time', 'product_view', 'size_select', 'add_to_cart', 'begin_checkout', 'order_placed'] as const;
export type InsightType = typeof EVENT_TYPES[number];

/** What the browser sends for one event. */
export interface InsightEvent { t: InsightType; p?: string; slug?: string; label?: string; size?: string; value?: number; d?: number }

/** How the visit arrived: sent with the session's first page view only. */
export interface Landing { ref?: string; utm_source?: string; utm_medium?: string; utm_campaign?: string; gclid?: boolean; fbclid?: boolean }

export interface InsightBatch { v: string; s: string; n?: boolean; l?: Landing; e: InsightEvent[] }

export const VISITOR_COOKIE = 'dj_vid';
export const SESSION_COOKIE = 'dj_sid';
/** A visit ends after 30 minutes without activity (as in Google Analytics). */
export const SESSION_IDLE_MS = 30 * 60_000;
/** localStorage: 'ok' (notice closed) or 'no' (don't measure my visits). */
export const CONSENT_KEY = 'dj-cookies';

const ID = /^[A-Za-z0-9-]{8,40}$/;
const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) || null : null);

/** "/producto/x?talla=40#y" → "/producto/x"; order pages lose their id (it links to a customer). */
export function cleanPath(p: string): string {
  let path = (p.split(/[?#]/)[0] || '/').slice(0, 200);
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path.replace(/^\/pedido\/[^/]+/, '/pedido');
}

export function isBot(ua: string): boolean {
  return !ua || /bot|crawl|spider|slurp|facebookexternalhit|whatsapp\/|preview|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|node-fetch|axios|go-http/i.test(ua);
}

export function deviceOf(ua: string): string {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|iPod|Android|BlackBerry|Opera Mini|IEMobile/i.test(ua)) return 'móvil';
  return 'computadora';
}

/** Panama's provinces and comarcas (ISO 3166-2:PA codes, as Vercel sends them). */
const PA_REGIONS: Record<string, string> = {
  '1': 'Bocas del Toro', '2': 'Coclé', '3': 'Colón', '4': 'Chiriquí', '5': 'Darién', '6': 'Herrera', '7': 'Los Santos',
  '8': 'Panamá', '9': 'Veraguas', '10': 'Panamá Oeste', EM: 'Emberá', KY: 'Guna Yala', NB: 'Ngäbe-Buglé', NT: 'Naso Tjër Di',
};

/** Vercel's geo headers → { country, region, city } (city level; nothing when unknown). */
export function geoFrom(h: { get(name: string): string | null }): { country: string | null; region: string | null; city: string | null } {
  const dec = (v: string | null) => { if (!v) return null; try { return decodeURIComponent(v).slice(0, 80); } catch { return v.slice(0, 80); } };
  const country = cut(h.get('x-vercel-ip-country'), 4);
  const rawRegion = cut(h.get('x-vercel-ip-country-region'), 10);
  const region = rawRegion ? (country === 'PA' ? PA_REGIONS[rawRegion] ?? rawRegion : rawRegion) : null;
  return { country, region, city: dec(h.get('x-vercel-ip-city')) };
}

const host = (ref: string | undefined) => { try { return ref ? new URL(ref).hostname.replace(/^www\./, '').toLowerCase() : ''; } catch { return ''; } };

/**
 * The traffic source of a visit, from its UTM tags, ad click ids and referrer:
 * Google Ads, Google (búsqueda), Instagram, Facebook, WhatsApp, TikTok, Email,
 * Otros buscadores, Otros sitios or Directo. ownHost: the shop's own domain.
 */
export function classifySource(l: Landing | undefined, ownHost = ''): { source: string; referrerHost: string | null } {
  const h = host(l?.ref);
  const referrerHost = h && h !== ownHost.replace(/^www\./, '') ? h : null;
  const src = (l?.utm_source ?? '').toLowerCase();
  const med = (l?.utm_medium ?? '').toLowerCase();
  const paid = /cpc|ppc|paid|ads?$|display|cpm/.test(med);

  if (l?.gclid || (/google/.test(src) && paid)) return { source: 'Google Ads', referrerHost };
  if (src) {
    if (/^(ig|instagram)/.test(src)) return { source: 'Instagram', referrerHost };
    if (/^(fb|facebook|meta)/.test(src)) return { source: 'Facebook', referrerHost };
    if (/whats|^wa$/.test(src)) return { source: 'WhatsApp', referrerHost };
    if (/tiktok/.test(src)) return { source: 'TikTok', referrerHost };
    if (/mail|newsletter|boletin/.test(src) || med === 'email') return { source: 'Email', referrerHost };
    if (/google/.test(src)) return { source: 'Google (búsqueda)', referrerHost };
    return { source: src.slice(0, 40), referrerHost };
  }
  const r = referrerHost ?? '';
  if (/(^|\.)instagram\.com$/.test(r)) return { source: 'Instagram', referrerHost };
  if (/(^|\.)(facebook\.com|fb\.com|messenger\.com)$/.test(r)) return { source: 'Facebook', referrerHost };
  if (l?.fbclid) return { source: 'Facebook', referrerHost };
  if (/(^|\.)(wa\.me|whatsapp\.com)$/.test(r)) return { source: 'WhatsApp', referrerHost };
  if (/(^|\.)google\.[a-z.]+$/.test(r) || r === 'googleusercontent.com') return { source: 'Google (búsqueda)', referrerHost };
  if (/(^|\.)tiktok\.com$/.test(r)) return { source: 'TikTok', referrerHost };
  if (/paguelofacil|pfserver/.test(r)) return { source: 'Directo', referrerHost };   // back from the card payment page
  if (/(^|\.)(bing\.com|yahoo\.com|duckduckgo\.com|ecosia\.org|search\.brave\.com)$/.test(r)) return { source: 'Otros buscadores', referrerHost };
  if (r) return { source: 'Otros sitios', referrerHost };
  return { source: 'Directo', referrerHost: null };
}

export interface InsightRow {
  visitor_id: string; session_id: string; type: InsightType; path: string | null; slug: string | null; label: string | null;
  size: string | null; value: number | null; duration_ms: number | null; new_visitor: boolean | null;
  source: string | null; referrer_host: string | null; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null;
  device: string | null; country: string | null; region: string | null; city: string | null;
}

/**
 * A batch from the browser → database rows, or null when it isn't valid.
 * At most 30 events; unknown types and oversized values are dropped. The
 * session's source, device and location go on its first event of the batch.
 */
export function rowsFrom(batch: unknown, ctx: { ua: string; geo: ReturnType<typeof geoFrom>; ownHost?: string }): InsightRow[] | null {
  const b = batch as Partial<InsightBatch> | null;
  if (!b || typeof b.v !== 'string' || typeof b.s !== 'string' || !ID.test(b.v) || !ID.test(b.s) || !Array.isArray(b.e)) return null;
  const events = b.e.slice(0, 30).filter((e): e is InsightEvent => !!e && (EVENT_TYPES as readonly string[]).includes((e as InsightEvent).t));
  if (!events.length) return null;
  const landing = b.l && typeof b.l === 'object' ? b.l : undefined;
  const src = landing ? classifySource(landing, ctx.ownHost) : null;
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  return events.map((e, i) => {
    const first = i === 0;
    return {
      visitor_id: b.v!, session_id: b.s!, type: e.t,
      path: typeof e.p === 'string' ? cleanPath(e.p) : null,
      slug: cut(e.slug, 120), label: cut(e.label, 120), size: cut(e.size, 12),
      value: num(e.value, 100_000) != null ? Math.round(e.value! * 100) / 100 : null,
      duration_ms: e.t === 'page_time' ? (num(e.d, 6 * 3_600_000) != null ? Math.round(e.d!) : null) : null,
      new_visitor: first && typeof b.n === 'boolean' ? b.n : null,
      source: first && src ? src.source : null,
      referrer_host: first && src ? src.referrerHost : null,
      utm_source: first ? cut(landing?.utm_source, 60) : null,
      utm_medium: first ? cut(landing?.utm_medium, 60) : null,
      utm_campaign: first ? cut(landing?.utm_campaign, 80) : null,
      device: first ? deviceOf(ctx.ua) : null,
      country: first ? ctx.geo.country : null, region: first ? ctx.geo.region : null, city: first ? ctx.geo.city : null,
    };
  }).filter(r => r.type !== 'page_time' || (r.duration_ms ?? 0) > 0);
}
