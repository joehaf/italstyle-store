import { NextResponse, type NextRequest } from 'next/server';
import { getCatalog, getProduct } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

/** Main photo per product slug, for cart lines saved before they carried one. */
export async function GET(req: NextRequest) {
  const slugs = (req.nextUrl.searchParams.get('s') ?? '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 30);
  const c = await getCatalog();
  const out: Record<string, string | null> = {};
  for (const s of slugs) out[s] = getProduct(c, s)?.image ?? null;
  return NextResponse.json(out, { headers: { 'Cache-Control': 'public, s-maxage=300', 'X-Robots-Tag': 'noindex' } });
}
