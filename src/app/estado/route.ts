import { NextResponse } from 'next/server';
import { getCatalog, setupStatus } from '@/lib/catalog';
import { ordersDb } from '@/lib/orders';
import { pfConfig } from '@/lib/payments/paguelofacil';

export const dynamic = 'force-dynamic';

/** Setup check: what the website can read from Supabase, and whether card payments are set up. Never keys or URLs. */
export async function GET() {
  const c = await getCatalog();
  return NextResponse.json({
    status: setupStatus(c) ?? 'OK',
    source: c.source,
    preview: c.preview,
    productsReadable: c.rawProducts ?? 0,
    download: c.download ?? null,
    productsShown: c.products.length,
    productsInStock: c.products.filter(p => p.inStock).length,
    payments: paymentsCheck(),
  }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

/** Shape of the PagueloFácil settings only (lengths and character classes), to spot paste mistakes. */
function paymentsCheck() {
  const raw = process.env.PAGUELOFACIL_CCLW ?? '';
  const cclw = raw.trim();
  const cfg = pfConfig();
  return {
    ready: !!cfg && !!ordersDb(),
    env: cfg?.env ?? null,
    envVar: process.env.PAGUELOFACIL_ENV ? process.env.PAGUELOFACIL_ENV.trim().toLowerCase() : '(not set → sandbox)',
    cclwLength: cclw.length,
    cclwOnlyHex: /^[0-9A-Fa-f]+$/.test(cclw),
    cclwHadSpacesOrQuotes: raw !== cclw || /["'\s]/.test(cclw),
    tokenSet: !!process.env.PAGUELOFACIL_ACCESS_TOKEN?.trim(),
    ordersKeySet: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}
