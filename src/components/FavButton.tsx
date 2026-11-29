'use client';

import { HeartIcon } from './icons';
import { useStore, type FavItem } from './providers';

export function FavButton({ item, className = '', size = 18 }: { item: FavItem; className?: string; size?: number }) {
  const { isFav, toggleFav } = useStore();
  const on = isFav(item.slug);
  return (
    <button
      className={`icon-btn ${className}`}
      aria-label={on ? 'Quitar de favoritos' : 'Añadir a favoritos'}
      aria-pressed={on}
      onClick={e => { e.preventDefault(); toggleFav(item); }}
    >
      <HeartIcon size={size} filled={on} />
    </button>
  );
}
