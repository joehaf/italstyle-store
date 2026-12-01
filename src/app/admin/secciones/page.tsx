/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { SelectAll } from '@/components/admin/SelectAll';
import { money } from '@/config/store';
import { requireAdmin } from '@/lib/admin/auth';
import { HOME_SECTIONS, collectionView, getCatalog, homeSelections, invalidateCatalog, searchProducts } from '@/lib/catalog';
import type { FullProduct } from '@/lib/catalog-types';
import { sized } from '@/lib/img';
import { COLLECTIONS } from '@/lib/naming';
import { ordersDb } from '@/lib/orders';
import { sectionAdd, sectionRemove, sectionUndo } from '../actions';

type Props = { searchParams: Promise<{ s?: string; q?: string; msg?: string }> };

const SECTIONS: Array<[string, string]> = [
  ...HOME_SECTIONS,
  ['nuevos', 'Nuevos ingresos (página)'], ['ceremonia', 'Ceremonia'], ['rebajas', 'Rebajas'],
  ...COLLECTIONS.map(c => [c.slug, `${c.group === 'ropa' ? 'Ropa' : 'Accesorios'} · ${c.title}`] as [string, string]),
];

export default async function SectionsAdmin({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const section = SECTIONS.some(([k]) => k === sp.s) ? sp.s! : SECTIONS[0][0];
  const q = (sp.q ?? '').trim();
  invalidateCatalog();   // always show the latest
  const c = await getCatalog();
  const home = homeSelections(c);
  const current: FullProduct[] = section === 'inicio-seleccion' ? home.essentials
    : section === 'inicio-nuevos' ? home.fresh
    : collectionView(c, section)?.products ?? [];
  const inSection = new Set(current.map(p => p.slug));
  const added = new Set(c.overrides?.[section]?.add ?? []);
  const results = q ? searchProducts(c, q).filter(p => !inSection.has(p.slug)).slice(0, 60) : [];

  const db = ordersDb();
  const { data: rows, error } = db
    ? await db.from('section_overrides').select('id, product_slug, mode').eq('section', section).order('created_at')
    : { data: [], error: null };
  const removed = (rows ?? []).filter(r => r.mode === 'remove');
  const nameOf = (slug: string) => c.products.find(p => p.slug === slug)?.name ?? slug;
  const label = SECTIONS.find(([k]) => k === section)![1];

  return (
    <section className="gutter flex flex-col gap-6 py-8 md:px-10">
      <h1 className="display m-0 text-4xl leading-none">Secciones</h1>
      {sp.msg && <p className="m-0 bg-white px-4 py-3 text-sm font-semibold" role="status">{sp.msg}</p>}
      {error && <p className="m-0 text-sm font-semibold text-sale">{/section_overrides/.test(error.message) ? 'Ejecuta supabase/migrations/0007_codes_sections.sql en Supabase para editar secciones.' : error.message}</p>}

      <form method="get" className="flex flex-wrap items-end gap-4 bg-white p-5">
        <label className="flex min-w-[260px] flex-col gap-1">
          <span className="text-xs text-muted">Sección</span>
          <select name="s" defaultValue={section} className="input-line bg-transparent">
            {SECTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <button className="btn btn-dark !min-h-10">Ver</button>
        <p className="m-0 basis-full text-xs leading-relaxed text-muted">
          Cada sección se llena sola según su categoría. Aquí puedes quitar productos o añadir otros: los añadidos a mano aparecen primero.
          Solo se muestran productos con stock y foto.
        </p>
      </form>

      {/* Current contents */}
      <form id="current" className="flex flex-col gap-3 bg-white p-5">
        <input type="hidden" name="section" value={section} />
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="label m-0">{label} · {current.length} producto{current.length === 1 ? '' : 's'}</h2>
          <span className="ml-auto" />
          <label className="flex items-center gap-2 text-[13px]"><SelectAll form="current" name="slugs" /> Todos</label>
          <button formAction={sectionRemove} className="btn btn-outline !min-h-9 !text-[11px]">Quitar seleccionados</button>
        </div>
        <Grid products={current} added={added} />
      </form>

      {removed.length > 0 && (
        <div className="flex flex-col gap-2 bg-white p-5 text-[13px]">
          <h2 className="label m-0">Quitados a mano</h2>
          {removed.map(r => (
            <form key={r.id} action={sectionUndo} className="flex items-center gap-3">
              <input type="hidden" name="id" value={r.id} /><input type="hidden" name="section" value={section} />
              <span>{nameOf(r.product_slug)}</span>
              <button className="text-xs underline underline-offset-2">Volver a mostrar</button>
            </form>
          ))}
        </div>
      )}

      {/* Add products */}
      <div className="flex flex-col gap-3 bg-white p-5">
        <h2 className="label m-0">Añadir productos a {label}</h2>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="s" value={section} />
          <input name="q" defaultValue={q} placeholder="Busca por código, nombre o color (ej. corbatín, CONC22)" className="input-line min-w-[260px] flex-1 bg-transparent" />
          <button className="btn btn-dark !min-h-10">Buscar</button>
        </form>
        {q && (
          <form id="add" className="flex flex-col gap-3">
            <input type="hidden" name="section" value={section} />
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[13px] text-muted">{results.length} resultado{results.length === 1 ? '' : 's'} que no están en la sección</span>
              <span className="ml-auto" />
              {results.length > 0 && <label className="flex items-center gap-2 text-[13px]"><SelectAll form="add" name="slugs" /> Todos</label>}
              {results.length > 0 && <button formAction={sectionAdd} className="btn btn-dark !min-h-9 !text-[11px]">Añadir seleccionados</button>}
            </div>
            <Grid products={results} added={new Set()} />
          </form>
        )}
      </div>

      <Link href={section.startsWith('inicio') ? '/' : `/coleccion/${section}`} target="_blank" className="self-start text-xs underline underline-offset-2">Ver la sección en la web ↗</Link>
    </section>
  );
}

function Grid({ products, added }: { products: FullProduct[]; added: Set<string> }) {
  if (!products.length) return <p className="m-0 text-sm text-muted">Nada por aquí.</p>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {products.map(p => (
        <label key={p.slug} className="flex cursor-pointer flex-col gap-1.5 text-[12px]">
          <div className="relative aspect-[3/4] overflow-hidden bg-photo">
            {p.image && <img src={sized(p.image, 300)!} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
            <input type="checkbox" name="slugs" value={p.slug} className="absolute left-2 top-2 h-4 w-4 accent-ink" aria-label={`Seleccionar ${p.name}`} />
            {added.has(p.slug) && <span className="absolute bottom-0 left-0 bg-ink px-1.5 py-0.5 text-[10px] text-white">Añadido a mano</span>}
          </div>
          <span className="leading-snug">{p.name}</span>
          <span className="text-muted">{p.styleCode} · {money(p.price)}</span>
        </label>
      ))}
    </div>
  );
}
