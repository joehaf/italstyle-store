import { siteUrl } from '@/components/JsonLd';
import { GOOGLE_CATEGORY } from '@/config/seo';
import { STORE, withItbms } from '@/config/store';
import { getFullCatalog } from '@/lib/catalog';
import { sized } from '@/lib/img';
import { CATEGORY_PLURAL_ES } from '@/lib/naming';

// Built per request from the live catalog (a build-time snapshot can be empty); the CDN caches it for an hour.
export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tag = (name: string, value: string | null | undefined) => (value ? `<g:${name}>${esc(value)}</g:${name}>` : '');

/**
 * Google Merchant Center product feed (free listings + Shopping / Performance
 * Max ads). Add it in Merchant Center → Products → Feeds → "Scheduled fetch"
 * with https://<domain>/feed/google.xml. One item per size (Google wants
 * apparel by size), grouped by product colour. Prices include ITBMS, as
 * Google requires outside the US.
 */
export async function GET() {
  const c = await getFullCatalog();
  const site = siteUrl();
  const items: string[] = [];
  for (const p of c.products) {
    if (!p.inStock || !p.image || c.preview) continue;
    const description = (p.description ?? `${p.name} ${STORE.brand}. Ref. ${p.styleCode}.`).replace(/\s+/g, ' ').slice(0, 4900);
    const images = p.images.slice(1, 10).map(i => tag('additional_image_link', sized(i.url, 1200)));
    for (const s of p.sizes) {
      const id = `${p.slug}-${s.size}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 50);
      items.push(['<item>',
        tag('id', id),
        tag('item_group_id', p.slug.slice(0, 50)),
        tag('title', `${p.name} talla ${s.size}`.slice(0, 150)),
        tag('description', description),
        tag('link', `${site}/producto/${p.slug}?talla=${encodeURIComponent(s.size)}`),
        tag('image_link', sized(p.image, 1200)),
        ...images,
        tag('availability', s.inStock ? 'in_stock' : 'out_of_stock'),
        tag('price', `${withItbms(p.compareAt ?? p.price).toFixed(2)} USD`),
        p.compareAt ? tag('sale_price', `${withItbms(p.price).toFixed(2)} USD`) : '',
        tag('brand', STORE.brand),
        tag('mpn', p.styleCode),
        tag('identifier_exists', 'no'),
        tag('condition', 'new'),
        tag('google_product_category', GOOGLE_CATEGORY[p.category] ?? 'Apparel & Accessories > Clothing'),
        tag('product_type', `${CATEGORY_PLURAL_ES[p.category] ?? p.category}`),
        tag('gender', 'male'),
        tag('age_group', 'adult'),
        tag('color', p.colorLabel),
        tag('size', s.size),
        '</item>'].filter(Boolean).join(''));
    }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>${esc(`${STORE.brand} Panamá`)}</title><link>${esc(site)}</link><description>${esc(`${STORE.brand} Panamá`)}</description>
${items.join('\n')}
</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, s-maxage=3600' } });
}
