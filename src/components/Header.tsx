'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BagIcon, HeartIcon, MenuIcon, SearchIcon } from './icons';
import { useStore } from './providers';
import { STORE } from '@/config/store';

/**
 * Left: Menú · centre: wordmark · right: search, favourites, cart.
 * Transparent with white icons over the home hero; solid white with a bottom
 * border everywhere else and once you scroll (design: Layout and behavior).
 */
export function Header() {
  const home = usePathname() === '/';
  const { setMenuOpen, setCartOpen, cart } = useStore();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!home) return;
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [home]);

  const clear = home && !scrolled;
  const count = cart.reduce((s, i) => s + i.qty, 0);

  return (
    <header
      className={`sticky top-0 z-40 grid grid-cols-[1fr_auto_1fr] items-center px-1 sm:px-5 transition-colors duration-300 ${
        home ? 'h-[72px] md:h-20' : 'h-[72px]'
      } ${clear ? 'on-dark bg-transparent text-white' : 'bg-white text-ink border-b border-line'}`}
    >
      <div className="flex items-center">
        <button
          onClick={() => setMenuOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 px-2 text-[13px]"
          aria-label="Abrir menú"
        >
          <MenuIcon />
          <span className="hidden sm:inline">Menú</span>
        </button>
      </div>

      <Link
        href="/"
        aria-label={`${STORE.brand} — inicio`}
        className="whitespace-nowrap text-[17px] font-medium uppercase tracking-[var(--tracking-logo)] sm:text-[22px]"
      >
        {STORE.brand}
      </Link>

      <div className="flex items-center justify-end">
        <Link href="/buscar" className="icon-btn" aria-label="Buscar"><SearchIcon /></Link>
        <Link href="/favoritos" className="icon-btn hidden sm:inline-flex" aria-label="Favoritos"><HeartIcon /></Link>
        <button className="icon-btn relative" aria-label={`Carrito (${count})`} onClick={() => setCartOpen(true)}>
          <BagIcon />
          {count > 0 && (
            <span className={`absolute right-1.5 top-1.5 min-w-4 px-1 text-[10px] leading-4 ${clear ? 'bg-white text-ink' : 'bg-ink text-white'}`}>
              {count}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
