import { OPENING_HOURS, returnPolicyJsonLd } from '@/config/seo';
import { STORE } from '@/config/store';

/** Structured data for Google (schema.org), rendered as a JSON-LD script. */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

/** The physical store, for Google Search / Maps ("Dan John Panamá"). */
export function storeJsonLd(site: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ClothingStore',
    '@id': `${site}/#store`,
    name: `${STORE.brand} Panamá`,
    url: site,
    image: `${site}/opengraph-image.jpg`,
    logo: `${site}/icon.png`,
    telephone: STORE.whatsapp ? `+${STORE.whatsapp}` : undefined,
    priceRange: '$$',
    currenciesAccepted: 'USD',
    paymentAccepted: 'Visa, Mastercard',
    address: {
      '@type': 'PostalAddress',
      streetAddress: `${STORE.store.name}, ${STORE.store.unit}`,
      addressLocality: STORE.store.city,
      addressCountry: 'PA',
    },
    hasMap: STORE.store.mapsUrl || undefined,
    openingHoursSpecification: OPENING_HOURS.map(h => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.opens, closes: h.closes })),
    sameAs: [STORE.social.instagram, STORE.social.facebook, STORE.social.tiktok].filter(Boolean),
    hasMerchantReturnPolicy: returnPolicyJsonLd(),
  };
}

/** Public site address (SITE_URL), no trailing slash. */
export function siteUrl(): string {
  return process.env.SITE_URL?.replace(/\/$/, '')
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
}
