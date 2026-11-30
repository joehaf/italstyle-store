'use client';

import { usePathname } from 'next/navigation';
import { SHIRT_PROMO } from '@/config/promos';
import { STORE, freeShippingText } from '@/config/store';

/** Black 36px bar: scrolling messages on the home page, one static line elsewhere. */
export function AnnouncementBar() {
  const home = usePathname() === '/';
  const ship = freeShippingText();
  const promo = SHIRT_PROMO.active ? SHIRT_PROMO.banner : null;
  const messages = [promo, STORE.season, ship, 'Cambio de talla gratis', 'Pedidos por WhatsApp', `Visítanos en ${STORE.store.name}`].filter(Boolean) as string[];

  if (!home) {
    return (
      <div className="flex h-9 items-center justify-center bg-black px-4 text-center text-[11px] font-medium uppercase tracking-[0.16em] text-white">
        {[promo, ship, 'Cambio de talla gratis'].filter(Boolean).join(' · ')}
      </div>
    );
  }
  return (
    <div className="flex h-9 items-center overflow-hidden bg-black text-white" aria-label="Avisos">
      <div className="marquee text-[11px] font-medium uppercase tracking-[0.16em]">
        {[...messages, ...messages].map((m, i) => <span key={i} aria-hidden={i >= messages.length}>{m}</span>)}
      </div>
    </div>
  );
}
