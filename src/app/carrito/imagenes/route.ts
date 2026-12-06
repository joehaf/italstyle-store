import { NextResponse, type NextRequest } from 'next/server';
import { getCatalog, getProduct } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

/** Main photo, category and sale status per product slug, for cart lines saved before they carried them. */
export async function GET(req: NextRequest) {
  const slugs = (req.nextUrl.searchParams.get('s') ?? '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 30);
  const c = await getCatalog();
  const out: Record<string, { image: string | null; category: string | null; onSale: boolean }> = {};
  for (const s of slugs) { const p = getProduct(c, s); out[s] = { image: p?.image ?? null, category: p?.category ?? null, onSale: !!p?.compareAt }; }
  return NextResponse.json(out, { headers: { 'Cache-Control': 'public, s-maxage=300', 'X-Robots-Tag': 'noindex' } });
}
