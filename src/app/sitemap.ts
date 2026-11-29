import type { MetadataRoute } from 'next';
import { activeCollections, getCatalog } from '@/lib/catalog';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const c = await getCatalog();
  const base = process.env.SITE_URL ?? '';
  if (c.preview || !base) return [];
  return [
    { url: `${base}/` },
    ...activeCollections(c).map(k => ({ url: `${base}/coleccion/${k.slug}` })),
    ...c.products.map(p => ({ url: `${base}/producto/${p.slug}` })),
  ];
}
