import { NextResponse } from 'next/server';
import { getCatalog, setupStatus } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

/** Setup check: what the website can read from Supabase. Counts only, never keys or URLs. */
export async function GET() {
  const c = await getCatalog();
  return NextResponse.json({
    status: setupStatus(c) ?? 'OK',
    source: c.source,
    preview: c.preview,
    productsReadable: c.rawProducts ?? 0,
    productsShown: c.products.length,
    productsInStock: c.products.filter(p => p.inStock).length,
  }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
