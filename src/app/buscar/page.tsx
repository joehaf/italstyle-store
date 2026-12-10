import type { Metadata } from 'next';
import { ProductCard } from '@/components/ProductCard';
import { getCatalog, searchProducts, toCard } from '@/lib/catalog';

export const metadata: Metadata = { title: 'Buscar' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? '').trim().slice(0, 80);
  const results = q ? searchProducts(await getCatalog(), q) : [];
  return (
    <>
      <section className="gutter flex flex-col gap-6 pb-8 pt-10">
        <h1 className="display m-0 text-[clamp(36px,5vw,64px)] leading-none">Buscar</h1>
        <form action="/buscar" className="flex max-w-[560px] border-b border-ink" role="search">
          <label htmlFor="q" className="sr-only">Buscar productos</label>
          <input id="q" name="q" defaultValue={q} autoFocus placeholder="Camisa blanca, traje azul, CONC11…"
            className="min-w-0 flex-1 border-0 bg-transparent py-3.5 text-base outline-none" />
          <button className="label min-h-11 border-0 bg-transparent">Buscar</button>
        </form>
        {q && <span className="text-[13px] text-muted">{results.length} {results.length === 1 ? 'resultado' : 'resultados'} para “{q}”</span>}
      </section>
      {results.length > 0 && (
        <section data-ga-list-id="busqueda" data-ga-list-name="Búsqueda" className="grid grid-cols-2 gap-x-[2px] gap-y-8 pb-20 md:grid-cols-3 lg:grid-cols-4">
          {results.slice(0, 96).map(p => <ProductCard key={p.slug} p={toCard(p)} variant="grid" />)}
        </section>
      )}
      {q && results.length === 0 && <p className="gutter pb-24 text-sm text-muted">Sin resultados. Prueba con otra palabra o escríbenos por WhatsApp.</p>}
    </>
  );
}
