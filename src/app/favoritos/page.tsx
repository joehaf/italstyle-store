import type { Metadata } from 'next';
import { FavoritesList } from '@/components/FavoritesList';

export const metadata: Metadata = { title: 'Favoritos' };

export default function FavoritesPage() {
  return (
    <>
      <section className="gutter pb-8 pt-10">
        <h1 className="display m-0 text-[clamp(36px,5vw,64px)] leading-none">Favoritos</h1>
      </section>
      <FavoritesList />
    </>
  );
}
