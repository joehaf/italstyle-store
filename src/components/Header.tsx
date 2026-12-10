'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BagIcon, HeartIcon, MenuIcon, SearchIcon } from './icons';
import { useStore } from './providers';
import { STORE } from '@/config/store';
import { Logo } from './Logo';

/**
 * Left: Menú · centre: wordmark · right: search, favourites, cart.
 * Transparent with white icons over the home hero; solid white with a bottom
 * border everywhere else and once you scroll (design: Layout and behavior).
 * "Home" is decided in CSS (globals.css: body:has([data-home])), not from the
 * URL, so the server and the browser render identical markup.
 */
export function Header() {
  const { setMenuOpen, setCartOpen, cart } = useStore();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const count = cart.reduce((s, i) => s + i.qty, 0);

  return (
    <header data-ga-region="header"
      data-scrolled={scrolled ? '1' : undefined}
      className="site-header sticky top-0 z-40 grid h-[72px] grid-cols-[1fr_auto_1fr] items-center border-b border-line bg-white px-1 text-ink transition-colors duration-300 sm:px-5"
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

      <Link href="/" aria-label={`${STORE.brand} — inicio`} className="flex items-center">
        <Logo className="h-[17px] w-auto sm:h-[22px]" />
      </Link>

      <div className="flex items-center justify-end">
        <Link href="/buscar" className="icon-btn" aria-label="Buscar"><SearchIcon /></Link>
        <Link href="/favoritos" className="icon-btn hidden sm:inline-flex" aria-label="Favoritos"><HeartIcon /></Link>
        <button className="icon-btn relative" aria-label={`Carrito (${count})`} onClick={() => setCartOpen(true)}>
          <BagIcon />
          {count > 0 && (
            <span className="cart-count absolute right-1.5 top-1.5 min-w-4 bg-ink px-1 text-[10px] leading-4 text-white">
              {count}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
