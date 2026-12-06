import { BOGO_PROMO, SHIRT_PROMO, bogoOn } from '@/config/promos';
import { STORE, freeShippingText } from '@/config/store';

/**
 * Black 36px bar: scrolling messages on the home page, one static line elsewhere.
 * Both versions are in the HTML and CSS picks one (the home page carries a
 * [data-home] marker), so the server and the browser always render the same
 * markup — no hydration mismatch.
 */
export function AnnouncementBar() {
  const ship = freeShippingText();
  const promo = SHIRT_PROMO.active ? SHIRT_PROMO.banner : null;
  const bogo = bogoOn() ? BOGO_PROMO.banner : null;
  const messages = [bogo, promo, STORE.season, ship, 'Cambio de talla gratis', 'Pedidos por WhatsApp', `Visítanos en ${STORE.store.name}`].filter(Boolean) as string[];
  return (
    <>
      <div className="ann-static flex h-9 items-center justify-center bg-black px-4 text-center text-[11px] font-medium uppercase tracking-[0.16em] text-white">
        {/* phones: only the first message fits on one line */}
        {(() => { const all = [bogo, promo, ship].filter(Boolean) as string[]; return all.map((m, i) => (
          <span key={m} className={i ? 'hidden md:inline' : undefined}>{i ? ` · ${m}` : m}</span>
        )); })()}
      </div>
      <div className="ann-marquee hidden h-9 items-center overflow-hidden bg-black text-white" aria-label="Avisos">
        <div className="marquee text-[11px] font-medium uppercase tracking-[0.16em]">
          {[...messages, ...messages].map((m, i) => <span key={i} aria-hidden={i >= messages.length}>{m}</span>)}
        </div>
      </div>
    </>
  );
}
