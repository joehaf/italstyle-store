import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CollectionView } from '@/components/CollectionView';
import { SetupNotice } from '@/components/SetupNotice';
import { collectionPromo } from '@/config/promos';
import { COLLECTION_SEO } from '@/config/seo';
import { STORE } from '@/config/store';
import { collectionView, getCatalog, setupStatus, toCard } from '@/lib/catalog';

// ISR: rebuilt at most once a day (Vercel ISR writes). Stock changes only with the 3-day sync; admin saves refresh at once; checkout re-checks live stock.
export const revalidate = 86400;

// Rendered on first visit, then cached (see revalidate above).
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug;
  const view = collectionView(await getCatalog(), slug);
  if (!view) return { title: 'Colección' };
  const seo = COLLECTION_SEO[slug];
  const title = seo?.title ?? `${view.title} para hombre en Panamá`;
  const description = seo?.description ?? `${view.title} ${STORE.brand} en Panamá. Tienda en ${STORE.store.name} y envío en ${STORE.shippingArea}.`;
  return { title, description, alternates: { canonical: `/coleccion/${slug}` }, openGraph: { title, description } };
}

export default async function CollectionPage({ params }: Props) {
  const catalog = await getCatalog();
  const view = collectionView(catalog, (await params).slug);
  if (!view) notFound();
  return (
    <>
      <SetupNotice message={setupStatus(catalog)} />
      <CollectionView listId={view.slug} title={view.title} crumb={view.crumb} products={view.products.map(toCard)} categories={view.categories} promo={collectionPromo(view.slug)?.label} keepOrder={view.keepOrder} />
    </>
  );
}
