'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CloseIcon } from './icons';
import { useStore } from './providers';
import { Logo } from './Logo';

export interface MenuGroup { key: string; label: string; links: Array<{ href: string; label: string; strong?: boolean; promo?: string; sale?: boolean }> }

/** Slide-out drawer from the left (design 04): 300 ms ease-out, 45% black overlay, tabs switch the list. */
export function MenuDrawer({ groups }: { groups: MenuGroup[] }) {
  const { menuOpen, setMenuOpen } = useStore();
  const [tab, setTab] = useState(groups[0]?.key ?? 'ropa');
  const close = () => setMenuOpen(false);
  const current = groups.find(g => g.key === tab) ?? groups[0];

  return (
    <div className={`fixed inset-0 z-50 ${menuOpen ? '' : 'pointer-events-none'}`} aria-hidden={!menuOpen}>
      <div
        className={`absolute inset-0 bg-black/45 transition-opacity duration-300 ${menuOpen ? 'opacity-100' : 'opacity-0'}`}
        onClick={close}
      />
      <aside data-ga-region="menu"
        aria-label="Menú principal"
        className={`absolute inset-y-0 left-0 flex w-full flex-col bg-white transition-transform duration-300 ease-out sm:w-[440px] ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        inert={!menuOpen}
      >
        <div className="flex h-[72px] items-center justify-between border-b border-line pl-7 pr-5">
          <Logo className="h-[18px] w-auto" />
          <button className="icon-btn" aria-label="Cerrar menú" onClick={close}><CloseIcon /></button>
        </div>

        <div className="flex gap-[22px] border-b border-line px-7 pt-4" role="tablist">
          {groups.map(g => (
            <button
              key={g.key}
              role="tab"
              aria-selected={g.key === current?.key}
              onClick={() => setTab(g.key)}
              className={`min-h-11 border-b px-0.5 text-xs font-semibold uppercase tracking-[0.16em] ${
                g.key === current?.key ? 'border-ink text-ink' : 'border-transparent text-muted'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        <nav className="flex flex-1 flex-col overflow-y-auto px-7 py-4">
          {current?.links.map(l => (
            <Link key={l.href} href={l.href} onClick={close}
              className={`flex min-h-11 items-center gap-3 text-[15px] ${l.strong ? 'font-semibold' : ''} ${l.sale ? 'text-sale' : ''}`}>
              {l.label}
              {l.promo && <span className="text-[13px] font-semibold text-sale">{l.promo}</span>}
            </Link>
          ))}
        </nav>

        <div className="flex flex-col gap-1 border-t border-line px-7 pb-7 pt-5">
          <Link href="/tienda" onClick={close} className="flex min-h-11 items-center text-[13px]">Nuestra tienda en Panamá</Link>
          <Link href="/guia-de-tallas" onClick={close} className="flex min-h-11 items-center text-[13px]">Guía de tallas</Link>
          <Link href="/favoritos" onClick={close} className="flex min-h-11 items-center text-[13px]">Favoritos</Link>
          <span className="mt-2 text-xs text-muted">Panamá · Español</span>
        </div>
      </aside>
    </div>
  );
}
