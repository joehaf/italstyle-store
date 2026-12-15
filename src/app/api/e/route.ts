import { NextResponse, type NextRequest } from 'next/server';
import { isAdmin } from '@/lib/admin/auth';
import { geoFrom, isBot, rowsFrom } from '@/lib/insights';
import { ordersDb } from '@/lib/orders';

export const dynamic = 'force-dynamic';

const done = () => new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

/**
 * Collector for the first-party visit analytics (components/Insights.tsx):
 * anonymous events → Supabase analytics_events, with the source, device and
 * city-level location (Vercel's IP geolocation). Never reads the catalog.
 * Bots and the shop's own admin sessions are not counted. Always answers 204.
 */
export async function POST(req: NextRequest) {
  const ua = req.headers.get('user-agent') ?? '';
  if (isBot(ua) || (await isAdmin())) return done();
  const db = ordersDb();
  if (!db) return done();
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 20_000) return done();
    body = JSON.parse(text);
  } catch { return done(); }
  const ownHost = (() => { try { return new URL(process.env.SITE_URL ?? req.nextUrl.origin).hostname; } catch { return req.nextUrl.hostname; } })();
  const rows = rowsFrom(body, { ua, geo: geoFrom(req.headers), ownHost });
  if (!rows?.length) return done();
  const { error } = await db.from('analytics_events').insert(rows);
  if (error && !/analytics_events/.test(error.message)) console.error('[insights]', error.message);
  // Now and then, drop events older than ~13 months.
  if (Math.random() < 0.002) await db.rpc('analytics_prune').then(() => undefined, () => undefined);
  return done();
}
