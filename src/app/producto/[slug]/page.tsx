/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import { sized } from '@/lib/img';
import { notFound, permanentRedirect } from 'next/navigation';
import { Suspense } from 'react';
import { BuyBox } from '@/components/BuyBox';
import { Carousel } from '@/components/Carousel';
import { ProductCard } from '@/components/ProductCard';
import { SuitParts } from '@/components/SuitParts';
import { STORE, money, withItbms } from '@/config/store';
import { JsonLd, siteUrl } from '@/components/JsonLd';
import { returnPolicyJsonLd, shippingDetailsJsonLd } from '@/config/seo';
import { completeTheLook, getCatalog, getProduct, productDetails, toBuyBox, toCard } from '@/lib/catalog';

// ISR: rebuilt at most once a day (Vercel ISR writes). Stock changes only with the 3-day sync; admin saves refresh at once; checkout re-checks live stock.
export const revalidate = 86400;

// Rendered on first visit, then cached (see revalidate above).
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = getProduct(await getCatalog(), (await params).slug);
  if (!found) return { title: 'Producto' };
  const p = await productDetails(found);
  const first = (p.description ?? '').split(/(?<=\.)\s|\n/)[0]?.trim();
  const description = `${p.name} ${STORE.brand}: ${money(p.price)} + ITBMS.${first ? ` ${first}` : ''} Tienda en ${STORE.store.name} y envío en ${STORE.shippingArea}.`.slice(0, 300);
  // Share preview (WhatsApp, Instagram…): the product photo
  const image = sized(p.image, 1200);
  return {
    title: p.name, description, alternates: { canonical: `/producto/${p.slug}` },
    openGraph: { title: p.name, description, ...(image ? { images: [{ url: image }] } : {}) },
  };
}

const SLOTS = ['Foto 1 · frente', 'Foto 2 · modelo', 'Foto 3 · espalda', 'Foto 4 · detalle tejido'];

export default async function ProductPage({ params }: Props) {
  const catalog = await getCatalog();
  const found = getProduct(catalog, (await params).slug);
  if (!found) {
    const to = catalog.redirects?.[(await params).slug];
    if (to) permanentRedirect(`/producto/${to}`);
    notFound();
  }
  // The catalog carries no texts and two photos per product: this page loads its own.
  const p = await productDetails(found);
  const look = completeTheLook(catalog, p);
  const crumb = p.collectionSlug ? { label: p.collectionTitle!, href: `/coleccion/${p.collectionSlug}` } : null;
  const photos = p.images.length ? p.images : SLOTS.map(() => null);

  // Price with ITBMS included, the same as the Google Merchant feed (/feed/google.xml).
  const site = siteUrl();
  // No photo (unlisted page): no product data, Google requires an image.
  const jsonLd = !catalog.preview && p.images.length > 0 && {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.styleCode, mpn: p.styleCode, color: p.colorLabel,
    brand: { '@type': 'Brand', name: STORE.brand }, category: p.collectionTitle ?? undefined,
    image: p.images.map(i => sized(i.url, 1200)), description: p.description ?? undefined, url: `${site}/producto/${p.slug}`,
    offers: {
      '@type': 'Offer', url: `${site}/producto/${p.slug}`, priceCurrency: 'USD', price: withItbms(p.price).toFixed(2),
      itemCondition: 'https://schema.org/NewCondition',
      availability: `https://schema.org/${p.inStock ? 'InStock' : 'OutOfStock'}`,
      seller: { '@type': 'Organization', name: `${STORE.brand} Panamá` },
      shippingDetails: shippingDetailsJsonLd(p.price),
      hasMerchantReturnPolicy: returnPolicyJsonLd(p.category),
    },
  };

  return (
    <>
      {jsonLd && <JsonLd data={jsonLd} />}
      <section className="flex flex-wrap items-start">
        {/* Gallery: swipe carousel on mobile, 2-column grid from md */}
        <div className="no-scrollbar flex min-w-0 flex-[999_1_560px] snap-x snap-mandatory overflow-x-auto md:grid md:grid-cols-2 md:gap-[2px] md:overflow-visible">
          {photos.map((img, i) => (
            <div key={i} className={`relative flex aspect-[3/4] w-full shrink-0 snap-start items-center justify-center md:w-auto ${i % 3 === 0 ? 'bg-photo' : 'bg-photo-2'}`}>
              {img ? <img src={img.url} alt={img.alt || p.name} className="absolute inset-0 h-full w-full object-cover" loading={i < 2 ? 'eager' : 'lazy'} />
                : <span className="ph">{SLOTS[i] ?? `Foto ${i + 1}`}</span>}
              <span className="absolute bottom-3 right-3 text-[11px] text-muted md:hidden">{i + 1} / {photos.length}</span>
            </div>
          ))}
        </div>

        <div className="box-border min-w-0 flex-[1_1_420px] px-4 pb-14 pt-8 md:sticky md:top-[72px] md:max-w-[560px] md:px-12 md:pt-10">
          <Suspense fallback={null}>
            <BuyBox p={toBuyBox(p)} crumb={crumb} />
          </Suspense>
          {p.suitRole && p.suit.length > 0 && <div className="mt-6"><SuitParts parts={p.suit} role={p.suitRole} /></div>}
          <div className="mt-6">
            {(p.description || p.fit) && (
              <details className="acc" open>
                <summary>Descripción <span className="acc-sign" aria-hidden="true" /></summary>
                <p className="acc-body whitespace-pre-line">
                  {p.description}
                  {p.fit && !(p.description ?? '').toLowerCase().includes(p.fit.toLowerCase()) && <>{p.description && <br />}{p.fit}.</>}
                </p>
              </details>
            )}
            <details className="acc">
              <summary>Composición y cuidado <span className="acc-sign" aria-hidden="true" /></summary>
              <p className="acc-body">
                {p.composition || p.care
                  ? <>{p.composition}{p.composition && p.care && <br />}{p.care}</>
                  : 'Consúltanos por WhatsApp la composición y el cuidado de esta prenda.'}
              </p>
            </details>
            <details className="acc border-b border-line">
              <summary>Envíos y cambios <span className="acc-sign" aria-hidden="true" /></summary>
              <p className="acc-body">
                Entregas a domicilio solo dentro de {STORE.shippingArea}{STORE.shippingFee != null && <> (${STORE.shippingFee}{STORE.freeShippingFrom != null && <>, gratis desde ${STORE.freeShippingFrom}</>})</>} y retiro en tienda gratis. Cambio de talla gratis en tienda o a domicilio.
                {' '}Detalles en <a className="underline" href="/ayuda/envios">Envíos</a> y <a className="underline" href="/ayuda/cambios-y-devoluciones">Cambios</a>.
              </p>
            </details>
          </div>
        </div>
      </section>

      {look.length > 0 && (
        <section data-ga-list-id="completa-el-look" data-ga-list-name="Completa el look" className="pb-[88px] pt-[72px]">
          <Carousel header={<h2 className="h-section">Completa el look</h2>} itemClass="w-[clamp(200px,19vw,280px)]">
            {look.map(o => <ProductCard key={o.slug} p={toCard(o)} badge={null} />)}
          </Carousel>
        </section>
      )}
    </>
  );
}
