'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { type WelcomePopup, welcomePopup } from '@/config/promos';

const SKIP = /^\/(admin|checkout|pedido)(\/|$)/;

/**
 * Welcome popup announcing the current promotion. Shown once per browser
 * (remembered in localStorage), never during checkout, order pages or admin.
 * Rendered only after mount, so server and browser HTML always match.
 */
export function PromoPopup({ active }: { active: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // Chosen in the browser by today's date (the Christmas one until its last day).
  const [P, setP] = useState<WelcomePopup | null>(null);
  const KEY = `dj-promo-${P?.id ?? 'none'}`;
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const W = welcomePopup();
    if (!active || !W || SKIP.test(path)) return;
    let seen = false;
    try { seen = !!localStorage.getItem(`dj-promo-${W.id}`); } catch { seen = true; /* blocked storage: don't nag every page */ }
    if (seen) return;
    const t = setTimeout(() => { setP(W); setOpen(true); }, 0); // as soon as the page opens
    return () => clearTimeout(t);
  }, [active, path]);

  const close = () => {
    setOpen(false);
    try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
  };

  useEffect(() => {
    if (!open) return;
    btn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open || !P) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={close}>
      <div role="dialog" aria-modal="true" aria-labelledby="promo-title" onClick={e => e.stopPropagation()}
        className="relative flex w-full max-w-[420px] flex-col gap-4 bg-white p-8 text-center">
        <button onClick={close} aria-label="Cerrar" className="absolute right-3 top-3 h-9 w-9 text-xl leading-none">×</button>
        <span className="eyebrow">{P.eyebrow ?? 'Promoción'}</span>
        <h2 id="promo-title" className="display m-0 text-[clamp(28px,7vw,40px)] leading-[1.05]">{P.title}</h2>
        <p className="m-0 text-[14px] leading-relaxed text-muted">{P.text}</p>
        {P.extra && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="m-0 text-[15px] font-semibold uppercase tracking-[0.08em]">{P.extra.title}</h3>
            <p className="m-0 text-[14px] leading-relaxed text-muted">{P.extra.text}</p>
          </div>
        )}
        <button ref={btn} onClick={close} className="btn btn-dark">OK</button>
      </div>
    </div>
  );
}
