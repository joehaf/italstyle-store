'use client';

import Link from 'next/link';
import { money } from '@/config/store';
import { FavButton } from './FavButton';
import { ProductImage } from './ProductImage';
import { useStore } from './providers';

export function FavoritesList() {
  const { favs } = useStore();
  if (!favs.length) {
    return (
      <div className="gutter flex flex-col items-start gap-5 pb-24">
        <p className="text-sm text-muted">Aún no tienes favoritos. Toca el corazón en cualquier producto para guardarlo aquí.</p>
        <Link href="/coleccion/nuevos" className="btn btn-dark">Ver nuevos ingresos</Link>
      </div>
    );
  }
  return (
    <section className="grid grid-cols-2 gap-x-[2px] gap-y-8 pb-20 md:grid-cols-3 lg:grid-cols-4">
      {favs.map(f => (
        <div key={f.slug} className="card flex flex-col gap-2.5">
          <div className="relative">
            <Link href={`/producto/${f.slug}`} tabIndex={-1}><ProductImage src={f.image} alt={f.name} /></Link>
            <FavButton className="absolute right-0 top-0" item={f} />
          </div>
          <Link href={`/producto/${f.slug}`} className="px-3 text-[13px]">{f.name}</Link>
          <span className="px-3 text-[13px]">{money(f.price)}</span>
        </div>
      ))}
    </section>
  );
}
