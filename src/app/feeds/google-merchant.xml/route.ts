import { siteUrl } from '@/components/JsonLd';
import { GOOGLE_CATEGORY, shippingCost } from '@/config/seo';
import { STORE, withItbms } from '@/config/store';
import { getFullCatalog } from '@/lib/catalog';
import { sized } from '@/lib/img';
import { CATEGORY_PLURAL_ES } from '@/lib/naming';

// Built per request from the live catalog, so it follows every product, stock
// and price change; the CDN caches it for an hour.
export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tag = (name: string, value: string | null | undefined) => (value ? `<g:${name}>${esc(value)}</g:${name}>` : '');
const usd = (n: number) => `${n.toFixed(2)} USD`;

/** Short, stable hash so ids stay within Google's 50 characters. */
function hash(s: string): string {
  let h = 5381;
  for (const ch of s) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** One id per variant: product + size (≤ 50 characters, unique). */
function variantId(slug: string, size: string): string {
  const id = `${slug}-${size}`.toLowerCase().replace(/[^a-z0-9-]/g, '');
  return id.length <= 50 ? id : `${id.slice(0, 40)}-${hash(id)}`.slice(0, 50);
}

/**
 * Google Merchant Center feed (Performance Max, free listings).
 * Merchant Center → Products → Add products → From a file → "Add a link":
 * https://www.danjohnpanama.com/feeds/google-merchant.xml, fetched daily.
 * Only products whose page is live and listed (in stock, with photo); one item
 * per size; prices with ITBMS (required by Google outside the US); grouped
 * by product code (item_group_id).
 */
export async function GET() {
  const c = await getFullCatalog();
  const site = siteUrl();
  const items: string[] = [];
  for (const p of c.products) {
    if (c.preview || !p.inStock || !p.image) continue;
    const link = `${site}/producto/${p.slug}`;
    const description = (p.description ?? `${p.name} ${STORE.brand}. Ref. ${p.styleCode}.`).replace(/\s+/g, ' ').slice(0, 4900);
    const extra = p.images.slice(1, 11).map(i => tag('additional_image_link', sized(i.url, 1200)));
    const shipping = `<g:shipping><g:country>PA</g:country><g:service>Envío a domicilio</g:service><g:price>${usd(shippingCost(p.price))}</g:price></g:shipping>`;
    for (const s of p.sizes) {
      items.push(['<item>',
        tag('id', variantId(p.slug, s.size)),
        tag('item_group_id', p.styleCode),
        tag('title', `${p.name} talla ${s.size}`.slice(0, 150)),
        tag('description', description),
        tag('link', link),
        tag('image_link', sized(p.image, 1200)),
        ...extra,
        tag('availability', s.inStock ? 'in_stock' : 'out_of_stock'),
        tag('price', usd(withItbms(p.compareAt ?? p.price))),
        p.compareAt ? tag('sale_price', usd(withItbms(p.price))) : '',
        tag('brand', STORE.brand),
        tag('mpn', p.styleCode),
        tag('identifier_exists', 'no'),
        tag('condition', 'new'),
        tag('color', p.colorLabel),
        tag('size', s.size || 'Única'),   // a few items have no size in InterFuerza
        tag('gender', 'male'),
        tag('age_group', 'adult'),
        tag('google_product_category', GOOGLE_CATEGORY[p.category] ?? 'Apparel & Accessories > Clothing'),
        tag('product_type', CATEGORY_PLURAL_ES[p.category] ?? p.category),
        shipping,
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
