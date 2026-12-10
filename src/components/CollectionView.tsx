'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { CardProduct } from '@/lib/catalog-types';
import { track, useTrackOnce } from '@/lib/analytics';
import { sizeSort } from '@/lib/interfuerza/mapping';
import { gaItem, listParams } from '@/lib/tracking';
import { ChevronDown, CloseIcon, FilterIcon, Grid2Icon, Grid4Icon } from './icons';
import { ProductCard } from './ProductCard';

type Sort = 'destacados' | 'novedades' | 'precio-asc' | 'precio-desc';
const SORTS: Array<[Sort, string]> = [['destacados', 'Destacados'], ['novedades', 'Novedades'], ['precio-asc', 'Precio: menor a mayor'], ['precio-desc', 'Precio: mayor a menor']];
const PRICES: Array<[string, number, number]> = [['Hasta $50', 0, 50], ['$50 – $100', 50, 100], ['$100 – $200', 100, 200], ['Más de $200', 200, Infinity]];
const PAGE = 24;

export function CollectionView({ listId, title, crumb, products, categories, promo, keepOrder = false }: {
  /** Collection slug: GA4 item_list_id. */
  listId: string;
  title: string;
  keepOrder?: boolean;
  promo?: string | null;
  crumb: { label: string; href: string } | null;
  products: CardProduct[];
  categories: Array<[string, string]>;
}) {
  const [cat, setCat] = useState<string | null>(null);
  const [sizes, setSizes] = useState<string[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [prices, setPrices] = useState<number[]>([]);
  const [sort, setSort] = useState<Sort>('destacados');
  const [cols, setCols] = useState<2 | 4>(4);
  const [shown, setShown] = useState(PAGE);
  const [panel, setPanel] = useState(false);

  // ?tipo=camisas opens on that chip (shareable links); choosing a chip updates the address.
  const [ready, setReady] = useState(false);   // the ?tipo chip is applied: the list shown is final
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tipo');
    if (t && categories.some(([c]) => c === t)) setCat(t);
    setReady(true);
  }, [categories]);
  const pick = (c: string | null) => {
    setCat(c); setShown(PAGE); reset();
    const url = new URL(window.location.href);
    if (c) url.searchParams.set('tipo', c); else url.searchParams.delete('tipo');
    window.history.replaceState(window.history.state, '', url);
  };

  const base = useMemo(() => (cat ? products.filter(p => (p.chip ?? p.category) === cat) : products), [products, cat]);
  const allSizes = useMemo(() => [...new Set(base.flatMap(p => p.sizes.filter(s => s.inStock).map(s => s.size)))]
    .sort((a, b) => sizeSort(a) - sizeSort(b) || a.localeCompare(b)), [base]);
  const allColors = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of base) m.set(p.colorLabel, p.hex);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }, [base]);

  const list = useMemo(() => {
    let l = base.filter(p =>
      (!sizes.length || p.sizes.some(s => s.inStock && sizes.includes(s.size))) &&
      (!colors.length || colors.includes(p.colorLabel)) &&
      (!prices.length || prices.some(i => p.price >= PRICES[i][1] && p.price < PRICES[i][2])));
    l = l.slice();
    if (sort === 'novedades') l.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    else if (sort === 'precio-asc') l.sort((a, b) => a.price - b.price);
    else if (sort === 'precio-desc') l.sort((a, b) => b.price - a.price);
    else if (!keepOrder) l.sort((a, b) => Number(b.featured) - Number(a.featured) || b.sizes.filter(s => s.inStock).length - a.sizes.filter(s => s.inStock).length || b.units - a.units);
    return l;
  }, [base, sizes, colors, prices, sort, keepOrder]);

  // GA4 view_item_list: the products shown (first page), on arrival and on each chip change.
  useTrackOnce(ready ? `${listId}|${cat ?? ''}` : null, () => {
    const l = { id: listId, name: title };
    track('view_item_list', listParams(list.slice(0, PAGE).map((p, index) =>
      gaItem({ sku: p.styleCode, name: p.name, price: p.price, category: p.category }, { ...l, index })), l));
  });

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  const nFilters = sizes.length + colors.length + prices.length;
  const reset = () => { setSizes([]); setColors([]); setPrices([]); };
  const visible = list.slice(0, shown);

  return (
    <>
      <section className="gutter flex flex-col gap-3.5 pb-6 pt-10">
        <nav aria-label="Ruta" className="flex gap-2 text-xs text-muted">
          <Link href="/">Inicio</Link><span>/</span>
          {crumb && <><Link href={crumb.href}>{crumb.label}</Link><span>/</span></>}
          <span className="text-ink">{title}</span>
          {promo && <span className="font-semibold text-sale">{promo}</span>}
        </nav>
        <div className="flex flex-wrap items-baseline gap-4">
          <h1 className="display m-0 text-[clamp(36px,5vw,64px)] leading-none">{title}</h1>
          {promo && <span className="text-[clamp(18px,2.2vw,26px)] font-semibold text-sale">{promo}</span>}
          <span className="text-[13px] text-muted">{list.length} {list.length === 1 ? 'producto' : 'productos'}</span>
        </div>
        {categories.length > 0 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto pt-2">
            <button className={`chip ${cat === null ? 'chip-on' : ''}`} onClick={() => pick(null)}>Todos</button>
            {categories.map(([c, label]) => (
              <button key={c} className={`chip ${cat === c ? 'chip-on' : ''}`} onClick={() => pick(c)}>{label}</button>
            ))}
          </div>
        )}
      </section>

      {/* STICKY TOOLBAR (below the 72px header) */}
      <div className="gutter sticky top-[72px] z-30 flex flex-wrap items-center justify-between gap-2 border-y border-line bg-white">
        <button className="tool" onClick={() => setPanel(true)}>
          <FilterIcon />Filtrar{nFilters > 0 && <span className="font-normal tracking-normal">({nFilters})</span>}
        </button>
        <div className="flex items-center gap-4">
          <label className="tool relative">
            <span className="hidden sm:inline">Ordenar:</span>
            <select value={sort} onChange={e => setSort(e.target.value as Sort)}
              className="cursor-pointer appearance-none border-0 bg-transparent pr-5 font-semibold uppercase tracking-[0.16em] outline-none">
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-0" />
          </label>
          <div className="hidden lg:flex">
            <button className={`icon-btn ${cols === 2 ? '' : 'text-disabled'}`} aria-label="Vista 2 columnas" aria-pressed={cols === 2} onClick={() => setCols(2)}><Grid2Icon /></button>
            <button className={`icon-btn ${cols === 4 ? '' : 'text-disabled'}`} aria-label="Vista 4 columnas" aria-pressed={cols === 4} onClick={() => setCols(4)}><Grid4Icon /></button>
          </div>
        </div>
      </div>

      {/* PRODUCT GRID: edge-to-edge, 4 / 3 / 2 columns, 2px gutters */}
      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-5 px-6 py-24 text-center">
          <p className="text-sm text-muted">No hay productos con estos filtros.</p>
          {nFilters > 0 && <button className="btn btn-outline" onClick={reset}>Quitar filtros</button>}
        </div>
      ) : (
        <section data-ga-list-id={listId} data-ga-list-name={title} className={`grid grid-cols-2 gap-x-[2px] gap-y-8 pt-[2px] md:grid-cols-3 ${cols === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-4'}`}>
          {visible.map(p => <ProductCard key={p.slug} p={p} variant="grid" />)}
        </section>
      )}

      {list.length > 0 && (
        <section className="flex flex-col items-center gap-4 px-6 pb-[88px] pt-16">
          <span className="text-xs text-muted">Has visto {visible.length} de {list.length} productos</span>
          <div className="h-[2px] w-[220px] bg-line"><div className="h-[2px] bg-ink" style={{ width: `${(visible.length / list.length) * 100}%` }} /></div>
          {visible.length < list.length && (
            <button className="btn btn-outline mt-2 px-10" onClick={() => setShown(s => s + PAGE)}>Cargar más</button>
          )}
        </section>
      )}

      {/* FILTER PANEL */}
      <div className={`fixed inset-0 z-50 ${panel ? '' : 'pointer-events-none'}`} aria-hidden={!panel}>
        <div className={`absolute inset-0 bg-black/45 transition-opacity duration-300 ${panel ? 'opacity-100' : 'opacity-0'}`} onClick={() => setPanel(false)} />
        <aside inert={!panel} aria-label="Filtros"
          className={`absolute inset-y-0 left-0 flex w-full flex-col bg-white transition-transform duration-300 ease-out sm:w-[440px] ${panel ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="flex h-[72px] items-center justify-between border-b border-line pl-7 pr-5">
            <span className="label">Filtrar</span>
            <button className="icon-btn" aria-label="Cerrar filtros" onClick={() => setPanel(false)}><CloseIcon /></button>
          </div>
          <div className="flex flex-1 flex-col gap-8 overflow-y-auto px-7 py-6">
            <fieldset className="flex flex-col gap-3">
              <legend className="label mb-3">Talla</legend>
              <div className="grid grid-cols-4 gap-1.5">
                {allSizes.map(s => (
                  <button key={s} className="size-btn" aria-pressed={sizes.includes(s)} onClick={() => { setSizes(v => toggle(v, s)); setShown(PAGE); }}>{s}</button>
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="label mb-3">Color</legend>
              <div className="flex flex-col">
                {allColors.map(([label, hex]) => (
                  <label key={label} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input type="checkbox" className="accent-ink" checked={colors.includes(label)} onChange={() => { setColors(v => toggle(v, label)); setShown(PAGE); }} />
                    <span className="h-4 w-4 rounded-full border border-line" style={{ background: hex }} />{label}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="label mb-3">Precio</legend>
              {PRICES.map(([label], i) => (
                <label key={label} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" className="accent-ink" checked={prices.includes(i)} onChange={() => { setPrices(v => toggle(v, i)); setShown(PAGE); }} />{label}
                </label>
              ))}
            </fieldset>
          </div>
          <div className="flex gap-2 border-t border-line px-7 pb-7 pt-5">
            <button className="btn btn-outline flex-1 px-4" onClick={reset} disabled={!nFilters}>Quitar filtros</button>
            <button className="btn btn-dark flex-1 px-4" onClick={() => setPanel(false)}>Ver {list.length}</button>
          </div>
        </aside>
      </div>
    </>
  );
}
