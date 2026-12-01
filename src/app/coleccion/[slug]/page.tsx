import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CollectionView } from '@/components/CollectionView';
import { SetupNotice } from '@/components/SetupNotice';
import { collectionPromo } from '@/config/promos';
import { collectionView, getCatalog, setupStatus, toCard } from '@/lib/catalog';

export const revalidate = 300;

// Rendered on first visit, then cached for 5 minutes (ISR).
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = collectionView(await getCatalog(), (await params).slug);
  return { title: view?.title ?? 'Colección' };
}

export default async function CollectionPage({ params }: Props) {
  const catalog = await getCatalog();
  const view = collectionView(catalog, (await params).slug);
  if (!view) notFound();
  return (
    <>
      <SetupNotice message={setupStatus(catalog)} />
      <CollectionView title={view.title} crumb={view.crumb} products={view.products.map(toCard)} categories={view.categories} promo={collectionPromo(view.slug)?.label} keepOrder={view.keepOrder} />
    </>
  );
}
