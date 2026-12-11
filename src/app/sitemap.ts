import type { MetadataRoute } from 'next';
import { activeCollections, collectionView, getCatalog } from '@/lib/catalog';

export const revalidate = 86400;   // once a day (Vercel ISR writes)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const c = await getCatalog();
  const base = process.env.SITE_URL?.replace(/\/$/, '') ?? '';
  if (c.preview || !base) return [];
  const extra = ['ceremonia', 'nuevos', 'rebajas'].filter(s => (collectionView(c, s)?.products.length ?? 0) > 0);
  return [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    ...[...activeCollections(c).map(k => k.slug), ...extra].map(s => ({ url: `${base}/coleccion/${s}`, changeFrequency: 'daily' as const, priority: 0.8 })),
    ...c.products.filter(p => p.inStock && p.image).map(p => ({ url: `${base}/producto/${p.slug}`, changeFrequency: 'daily' as const, priority: 0.6 })),
    ...['/tienda', '/guia-de-tallas', '/ayuda/envios', '/ayuda/cambios-y-devoluciones', '/ayuda/contacto'].map(path => ({ url: `${base}${path}`, priority: 0.3 })),
  ];
}
