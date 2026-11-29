import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CollectionView } from '@/components/CollectionView';
import { collectionView, getCatalog, toCard } from '@/lib/catalog';

export const revalidate = 300;

// Rendered on first visit, then cached for 5 minutes (ISR).
export function generateStaticParams() { return []; }

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = collectionView(await getCatalog(), (await params).slug);
  return { title: view?.title ?? 'Colección' };
}

export default async function CollectionPage({ params }: Props) {
  const view = collectionView(await getCatalog(), (await params).slug);
  if (!view) notFound();
  return <CollectionView title={view.title} crumb={view.crumb} products={view.products.map(toCard)} categories={view.categories} />;
}
