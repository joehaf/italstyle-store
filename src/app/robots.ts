import type { MetadataRoute } from 'next';
import { getCatalog } from '@/lib/catalog';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const c = await getCatalog();
  if (c.preview || c.source !== 'supabase') return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/checkout', '/pedido', '/api'] }, sitemap: `${process.env.SITE_URL ?? ''}/sitemap.xml` };
}
