'use client';

import { useRef, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from './icons';

/** Horizontal product row that bleeds to the right edge (8px gutters), with prev/next buttons. */
export function Carousel({ header, children, itemClass = 'w-[clamp(220px,21vw,320px)]' }: {
  header: ReactNode; children: ReactNode[]; itemClass?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div className="flex flex-col gap-6">
      <div className="gutter flex flex-wrap items-end justify-between gap-4">
        {header}
        <div className="hidden items-center md:flex">
          <button className="icon-btn" aria-label="Anterior" onClick={() => go(-1)}><ChevronLeft /></button>
          <button className="icon-btn" aria-label="Siguiente" onClick={() => go(1)}><ChevronRight /></button>
        </div>
      </div>
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 pb-2 md:scroll-px-8 md:px-8">
        {children.map((c, i) => <div key={i} className={`shrink-0 snap-start ${itemClass}`}>{c}</div>)}
      </div>
    </div>
  );
}
