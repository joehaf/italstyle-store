import { NextResponse } from 'next/server';
import { getCatalog } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

/**
 * Setup check: what the website can read from Supabase, and what to fix.
 * Shows counts only, never keys or URLs.
 */
export async function GET() {
  const c = await getCatalog();
  const inStock = c.products.filter(p => p.inStock).length;
  let status: string;
  if (c.source === 'none' && /not set/.test(c.error ?? '')) {
    status = 'Faltan SUPABASE_URL y/o SUPABASE_ANON_KEY en Vercel (Settings → Environment Variables). Agrégalas y haz Redeploy.';
  } else if (c.source === 'none') {
    status = `No se pudo leer Supabase: ${(c.error ?? '').replace(/https?:\/\/\S+/g, '[url]').slice(0, 300)}`;
  } else if (c.settingsMissing) {
    status = 'Falta ejecutar supabase/migrations/0002_storefront.sql en el SQL Editor de Supabase (sin ella, los productos en borrador no son visibles).';
  } else if (!c.preview && c.products.length === 0) {
    status = 'Vista previa desactivada y ningún producto publicado con foto. Activa la vista previa: update store_settings set catalog_preview = true where id = 1;';
  } else if (c.rawProducts === 0) {
    status = 'Supabase responde pero no hay productos legibles. ¿El sync escribió en este mismo proyecto?';
  } else {
    status = 'OK';
  }
  return NextResponse.json({
    status,
    source: c.source,
    preview: c.preview,
    productsReadable: c.rawProducts ?? 0,
    productsShown: c.products.length,
    productsInStock: inStock,
  }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
