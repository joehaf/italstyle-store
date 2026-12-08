import Link from 'next/link';
import { ProductGrid } from '@/components/admin/ProductGrid';
import { requireAdmin } from '@/lib/admin/auth';
import { toModels } from '@/lib/admin/grid';
import { loadAdminProducts } from '@/lib/admin/products';
import { CATEGORY_PLURAL_ES } from '@/lib/naming';

export const metadata = { title: 'Productos con fotos' };

/** Go through the store with photos: select models or colours, hide / show / sale in bulk. */
export default async function ProductPhotos() {
  await requireAdmin();
  let error: string | null = null;
  let data: Awaited<ReturnType<typeof loadAdminProducts>> = { rows: [], saleColumns: true, labelColumn: true };
  try { data = await loadAdminProducts(); } catch (e) { error = String(e instanceof Error ? e.message : e); }
  const models = toModels(data.rows);
  const categories = [...new Set(models.map(m => m.category))]
    .map(c => [c, CATEGORY_PLURAL_ES[c] ?? c] as [string, string])
    .sort((a, b) => a[1].localeCompare(b[1], 'es'));

  return (
    <section className="gutter flex flex-col gap-5 py-8 md:px-10">
      <div className="flex flex-wrap items-baseline gap-4">
        <h1 className="display m-0 text-4xl leading-none">Productos</h1>
        <span className="chip chip-on">Con fotos</span>
        <Link href="/admin/productos" className="chip bg-white">Tabla</Link>
      </div>
      {error && <p className="m-0 text-sm font-semibold text-sale">{error}</p>}
      {!data.saleColumns && <p className="m-0 text-sm font-semibold text-sale">Ejecuta <code>supabase/migrations/0004_admin.sql</code> en Supabase para poder poner ofertas.</p>}
      <ProductGrid models={models} categories={categories} labelColumn={data.labelColumn} />
    </section>
  );
}
