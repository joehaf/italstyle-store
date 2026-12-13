/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { sized } from '@/lib/img';
import { SelectAll } from '@/components/admin/SelectAll';
import { money } from '@/config/store';
import { requireAdmin } from '@/lib/admin/auth';
import { filterProducts, loadAdminProducts, loadPreview, type AdminFilters } from '@/lib/admin/products';
import { ordersDb } from '@/lib/orders';
import { CATEGORY_PLURAL_ES } from '@/lib/naming';
import { applySale, clearSale, hideProducts, refreshStore, setPreview, showProducts } from '../actions';

type Props = { searchParams: Promise<Record<string, string | undefined>> };
const LIMIT = 300;

export default async function ProductsAdmin({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const f: AdminFilters = {
    q: (sp.q ?? '').trim(),
    maxStock: sp.max && Number(sp.max) > 0 ? Number(sp.max) : null,
    withZero: sp.cero === '1',
    sale: sp.oferta === 'si' ? 'yes' : sp.oferta === 'no' ? 'no' : 'all',
    category: sp.cat ?? '',
    visibility: sp.ver === 'visibles' ? 'shown' : sp.ver === 'ocultos' ? 'hidden' : sp.ver === 'sin-foto' ? 'nophoto' : 'all',
  };
  const preview = await loadPreview();
  // Migration 0006 (auto-publish rules) adds orders.tax: use it to know it has been run.
  const launchReady = !(await ordersDb()?.from('orders').select('tax').limit(1))?.error;
  let rows: Awaited<ReturnType<typeof loadAdminProducts>>['rows'] = [];
  let saleColumns = true;
  let error: string | null = null;
  try { ({ rows, saleColumns } = await loadAdminProducts()); } catch (e) { error = String(e instanceof Error ? e.message : e); }
  const categories = [...new Set(rows.map(r => r.category))].sort((a, b) => (CATEGORY_PLURAL_ES[a] ?? a).localeCompare(CATEGORY_PLURAL_ES[b] ?? b));
  const list = filterProducts(rows, f);
  const shown = list.slice(0, LIMIT);
  const query = new URLSearchParams(Object.entries({ q: f.q, max: sp.max ?? '', cero: sp.cero ?? '', oferta: sp.oferta ?? '', cat: f.category, ver: sp.ver ?? '' }).filter(([, v]) => v)).toString();
  const back = query ? `?${query}` : '';

  return (
    <section className="gutter flex flex-col gap-6 py-8 md:px-10">
      <div className="flex flex-wrap items-baseline gap-4">
        <h1 className="display m-0 text-4xl leading-none">Productos y ofertas</h1>
        <Link href="/admin/productos/fotos" className="chip bg-white">Con fotos</Link>
        <span className="chip chip-on">Tabla</span>
      </div>
      {sp.msg && <p className="m-0 bg-white px-4 py-3 text-sm font-semibold" role="status">{sp.msg}</p>}
      {error && <p className="m-0 text-sm font-semibold text-sale">{error}</p>}
      {!saleColumns && <p className="m-0 text-sm font-semibold text-sale">Ejecuta <code>supabase/migrations/0004_admin.sql</code> en Supabase para poder poner ofertas.</p>}

      {/* Store open / preview switch */}
      {preview !== null && (
        <div className={`flex flex-wrap items-center gap-4 p-5 ${preview ? 'border border-sale bg-white' : 'bg-white'}`}>
          <div className="flex flex-col gap-1 text-[13px]">
            <strong className="text-sm">{preview ? 'La tienda está en vista previa' : 'La tienda está abierta al público'}</strong>
            <span className="text-muted">
              {preview
                ? 'No aparece en Google y muestra también productos sin foto. Al abrirla, se ven todos los productos con foto que no estén ocultos.'
                : 'Se ven todos los productos con foto que no estén ocultos. Los productos nuevos aparecen solos cuando tienen foto (la tienda se actualiza a las 2 PM y 9 PM).'}
            </span>
            {preview && !launchReady && <span className="font-semibold text-sale">Antes de abrirla, ejecuta <code>supabase/migrations/0006_launch.sql</code> en Supabase.</span>}
          </div>
          <form action={setPreview} className="ml-auto">
            <input type="hidden" name="preview" value={preview ? '0' : '1'} />
            <button disabled={preview && !launchReady} className={`btn !min-h-10 disabled:opacity-40 ${preview ? 'btn-dark' : 'btn-outline'}`}>
              {preview ? 'Abrir la tienda al público' : 'Volver a vista previa'}
            </button>
          </form>
        </div>
      )}

      {/* Manual refresh, after a merchandise delivery */}
      {preview !== null && (
        <div className="flex flex-wrap items-center gap-4 bg-white p-5">
          <div className="flex flex-col gap-1 text-[13px]">
            <strong className="text-sm">Actualizar la tienda ahora</strong>
            <span className="text-muted">
              La web toma inventario y precios de Supabase a las 2 PM y 9 PM (y al guardar cambios aquí). Tras recibir mercancía nueva:
              ejecuta la sincronización de inventario, luego este botón para mostrarla en todas las páginas sin esperar.
            </span>
          </div>
          <form action={refreshStore} className="ml-auto">
            <button className="btn btn-outline !min-h-10">Actualizar la tienda ahora</button>
          </form>
        </div>
      )}

      {/* Search & filters (GET, so the URL can be bookmarked) */}
      <form className="flex flex-wrap items-end gap-x-5 gap-y-4 bg-white p-5" method="get">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1">
          <span className="text-xs text-muted">Buscar código, nombre o color</span>
          <input name="q" defaultValue={f.q} placeholder="ej. cong50, camisa azul" className="input-line w-full" />
        </label>
        <label className="flex w-[150px] flex-col gap-1">
          <span className="text-xs text-muted">Stock menor a</span>
          <input name="max" type="number" min={1} defaultValue={sp.max ?? ''} placeholder="ej. 3" className="input-line w-full" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Categoría</span>
          <select name="cat" defaultValue={f.category} className="input-line bg-transparent">
            <option value="">Todas</option>
            {categories.map(c => <option key={c} value={c}>{CATEGORY_PLURAL_ES[c] ?? c}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Oferta</span>
          <select name="oferta" defaultValue={sp.oferta ?? ''} className="input-line bg-transparent">
            <option value="">Todos</option>
            <option value="si">En oferta</option>
            <option value="no">Sin oferta</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">En la web</span>
          <select name="ver" defaultValue={sp.ver ?? ''} className="input-line bg-transparent">
            <option value="">Todos</option>
            <option value="visibles">Visibles</option>
            <option value="ocultos">Ocultos</option>
            <option value="sin-foto">Sin foto</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-3 text-[13px]">
          <input type="checkbox" name="cero" value="1" defaultChecked={f.withZero} className="accent-ink" /> Incluir agotados
        </label>
        <div className="flex gap-2 pb-1">
          <button className="btn btn-dark !min-h-10">Buscar</button>
          <Link href="/admin/productos" className="btn btn-outline !min-h-10">Limpiar</Link>
        </div>
      </form>

      {/* Bulk sale on the selected rows */}
      <form id="sale-form" className="flex flex-col gap-4">
        <input type="hidden" name="back" value={back} />
        <div className="sticky top-0 z-10 flex flex-wrap items-end gap-x-4 gap-y-3 border border-line bg-white p-4">
          <span className="text-[13px]">
            <strong>{list.length}</strong> producto{list.length === 1 ? '' : 's'}{list.length > LIMIT ? ` (mostrando ${LIMIT}; afina la búsqueda)` : ''}
          </span>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Tipo de oferta</span>
            <select name="mode" className="input-line bg-transparent">
              <option value="percent">% de descuento</option>
              <option value="price">Precio fijo ($)</option>
            </select>
          </label>
          <label className="flex w-[110px] flex-col gap-1">
            <span className="text-xs text-muted">Valor</span>
            <input name="value" inputMode="decimal" placeholder="30" className="input-line w-full" />
          </label>
          <button formAction={applySale} className="btn btn-dark !min-h-10">Aplicar a seleccionados</button>
          <button formAction={clearSale} className="btn btn-outline !min-h-10">Quitar oferta</button>
          <span className="mx-1 h-8 w-px bg-line" aria-hidden="true" />
          <button formAction={hideProducts} className="btn btn-outline !min-h-10">Ocultar de la web</button>
          <button formAction={showProducts} className="btn btn-outline !min-h-10">Mostrar en la web</button>
        </div>

        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[860px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.1em] text-muted">
                <th className="w-10 p-3"><SelectAll form="sale-form" /></th>
                <th className="p-3">Producto</th>
                <th className="p-3">Código</th>
                <th className="p-3">Color</th>
                <th className="p-3 text-right">Stock</th>
                <th className="p-3">Tallas</th>
                <th className="p-3 text-right">Precio</th>
                <th className="p-3">Oferta</th>
                <th className="p-3">Web</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(r => {
                const onSale = r.price < r.regular;
                return (
                  <tr key={r.id} className="border-b border-line align-middle last:border-0 hover:bg-off">
                    <td className="p-3"><input type="checkbox" name="ids" value={r.id} aria-label={`Seleccionar ${r.name}`} className="h-4 w-4 accent-ink" /></td>
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-14 w-11 shrink-0 overflow-hidden bg-photo">
                          {r.image && <img src={sized(r.image, 200)!} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
                        </div>
                        <div className="flex flex-col">
                          <Link href={`/producto/${r.slug}`} target="_blank" className="hover:underline">{r.name}</Link>
                          <span className="text-[11px] text-muted">{CATEGORY_PLURAL_ES[r.category] ?? r.category}</span>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap p-3 font-mono text-[12px]">{r.style}</td>
                    <td className="p-3">{r.colorLabel}</td>
                    <td className={`p-3 text-right font-semibold ${r.stock === 0 ? 'text-disabled' : r.stock < 3 ? 'text-sale' : ''}`}>{r.stock}</td>
                    <td className="p-3 text-[11px] text-muted">
                      {r.sizes.map(s => <span key={s.size} className={`mr-2 whitespace-nowrap ${s.stock ? 'text-ink' : 'line-through'}`}>{s.size}{s.stock ? ` (${s.stock})` : ''}</span>)}
                    </td>
                    <td className="whitespace-nowrap p-3 text-right">
                      {onSale
                        ? <><span className="font-semibold text-sale">{money(r.price)}</span> <span className="text-muted line-through">{money(r.regular)}</span></>
                        : r.regular ? money(r.regular) : <span className="text-muted">—</span>}
                    </td>
                    <td className="whitespace-nowrap p-3">
                      {r.salePercent != null ? <span className="font-semibold text-sale">-{r.salePercent}%</span>
                        : r.salePrice != null ? <span className="font-semibold text-sale">{money(r.salePrice)}{r.salePrice >= r.regular ? ' (≥ precio)' : ''}</span>
                        : <span className="text-muted">—</span>}
                    </td>
                    <td className="whitespace-nowrap p-3 text-[12px]">
                      {r.status === 'hidden' ? <span className="font-semibold text-sale">Oculto</span>
                        : !r.image ? <span className="text-muted">Sin foto</span>
                        : <span>Visible</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 && !error && <p className="m-0 p-6 text-sm text-muted">No hay productos con estos filtros.</p>}
        </div>
      </form>
    </section>
  );
}
