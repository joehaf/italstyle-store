'use client';
import { sized } from '@/lib/img';

/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useState } from 'react';
import type { SuitPart, SuitRole } from '@/lib/catalog-types';
import { money } from '@/config/store';
import { useStore } from './providers';

const ROLE: Record<SuitRole, string> = { jacket: 'Saco', pants: 'Pantalón', vest: 'Chaleco' };

/**
 * "Completa el traje": the matching jacket / trousers / waistcoat of this suit,
 * each with its own size selector and add-to-cart (modular suits are sold by piece).
 */
export function SuitParts({ parts, role }: { parts: SuitPart[]; role: SuitRole }) {
  if (!parts.length) return null;
  const others = [...new Set(parts.map(p => ROLE[p.role].toLowerCase()))].join(' y ');
  return (
    <section id="traje" className="flex flex-col gap-4 border-t border-line pt-6">
      <div className="flex flex-col gap-1">
        <span className="label !text-[11px]">Completa el traje</span>
        <p className="m-0 text-[13px] leading-relaxed text-muted">
          Este {ROLE[role].toLowerCase()} forma parte de un traje modular: elige el {others} a juego en tu talla.
        </p>
      </div>
      {parts.map(p => <Part key={p.slug} part={p} />)}
    </section>
  );
}

function Part({ part }: { part: SuitPart }) {
  const { addToCart, setCartOpen } = useStore();
  const only = part.sizes.length === 1 && part.sizes[0].inStock ? part.sizes[0].size : null;
  const [size, setSize] = useState<string | null>(only);
  const [nudge, setNudge] = useState(false);
  const inStock = part.sizes.some(s => s.inStock);
  const add = () => {
    if (!size) { setNudge(true); return; }
    addToCart({ slug: part.slug, name: part.name, size, price: part.price, styleCode: part.styleCode, image: part.image, refs: part.sizes.find(s => s.size === size)?.refs, onSale: !!part.onSale });
    setCartOpen(true);
  };
  return (
    <div className="flex gap-4">
      <Link href={`/producto/${part.slug}`} className="flex aspect-[3/4] w-24 shrink-0 items-center justify-center overflow-hidden bg-photo">
        {part.image ? <img src={sized(part.image, 300)!} alt={part.name} className="h-full w-full object-cover" loading="lazy" /> : <span className="ph !px-1">Foto</span>}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-2 text-[13px]">
          <Link href={`/producto/${part.slug}`} className="leading-snug">{part.name}</Link>
          <span className="shrink-0">{money(part.price)}</span>
        </div>
        {inStock ? (
          <>
            <span className={`text-[11px] ${nudge && !size ? 'text-red-700' : 'text-muted'}`}>
              {nudge && !size ? `Elige la talla del ${ROLE[part.role].toLowerCase()}` : `Talla del ${ROLE[part.role].toLowerCase()}`}
            </span>
            <div className="flex flex-wrap gap-1" role="group" aria-label={`Talla ${ROLE[part.role]}`}>
              {part.sizes.map(s => (
                <button key={s.size} className="size-btn !h-8 min-w-9 px-1.5 !text-[11px]" disabled={!s.inStock}
                  aria-pressed={size === s.size} onClick={() => { setSize(s.size); setNudge(false); }}>
                  {s.size}
                </button>
              ))}
            </div>
            <button className="btn btn-outline !min-h-10 self-start !px-5" onClick={add}>Añadir {ROLE[part.role].toLowerCase()}</button>
          </>
        ) : (
          <span className="text-[12px] text-muted">Agotado</span>
        )}
      </div>
    </div>
  );
}
