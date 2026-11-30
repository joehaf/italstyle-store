'use client';
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CloseIcon, WhatsAppIcon } from './icons';
import { useStore } from './providers';
import { money, whatsappUrl } from '@/config/store';

/**
 * Cart drawer from the right. No payment gateway yet: "Enviar pedido" opens
 * WhatsApp with the order written out; staff confirm stock and payment there.
 */
export function CartDrawer() {
  const { cartOpen, setCartOpen, cart, setQty } = useStore();
  const close = () => setCartOpen(false);

  // Lines saved before the cart stored a photo (or added before the product had one): look them up.
  const [found, setFound] = useState<Record<string, string | null>>({});
  const missing = [...new Set(cart.filter(i => !i.image && !(i.slug in found)).map(i => i.slug))].join(',');
  useEffect(() => {
    if (!cartOpen || !missing) return;
    let live = true;
    fetch(`/carrito/imagenes?s=${encodeURIComponent(missing)}`)
      .then(r => (r.ok ? r.json() : {}))
      .then((m: Record<string, string | null>) => { if (live) setFound(f => ({ ...f, ...m })); })
      .catch(() => {});
    return () => { live = false; };
  }, [cartOpen, missing]);
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

  const message = () => {
    const lines = cart.map(i => `• ${i.qty} × ${i.name} (Ref. ${i.styleCode}), talla ${i.size}: ${money(i.price * i.qty)}`);
    return ['Hola, quiero hacer este pedido:', ...lines, `Total: ${money(total)}`, '¿Me confirman disponibilidad y forma de pago?'].join('\n');
  };

  return (
    <div className={`fixed inset-0 z-50 ${cartOpen ? '' : 'pointer-events-none'}`} aria-hidden={!cartOpen}>
      <div className={`absolute inset-0 bg-black/45 transition-opacity duration-300 ${cartOpen ? 'opacity-100' : 'opacity-0'}`} onClick={close} />
      <aside
        aria-label="Carrito"
        inert={!cartOpen}
        className={`absolute inset-y-0 right-0 flex w-full flex-col bg-white transition-transform duration-300 ease-out sm:w-[440px] ${
          cartOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex h-[72px] items-center justify-between border-b border-line pl-7 pr-5">
          <span className="label">Carrito ({cart.reduce((s, i) => s + i.qty, 0)})</span>
          <button className="icon-btn" aria-label="Cerrar carrito" onClick={close}><CloseIcon /></button>
        </div>

        {cart.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 px-7 text-center">
            <p className="text-sm text-muted">Tu carrito está vacío.</p>
            <Link href="/coleccion/nuevos" onClick={close} className="btn btn-dark">Ver nuevos ingresos</Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 overflow-y-auto px-7">
              {cart.map(i => (
                <li key={`${i.slug}|${i.size}`} className="flex gap-4 border-b border-line py-5">
                  <Link href={`/producto/${i.slug}`} onClick={close} className="relative flex aspect-[3/4] w-20 shrink-0 items-center justify-center overflow-hidden bg-photo">
                    {(i.image ?? found[i.slug])
                      ? <img src={(i.image ?? found[i.slug])!} alt={i.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                      : <span className="ph">Foto</span>}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-1 text-[13px]">
                    <Link href={`/producto/${i.slug}`} onClick={close} className="leading-snug">{i.name}</Link>
                    <span className="text-muted">Talla {i.size} · Ref. {i.styleCode}</span>
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center border border-line">
                        <button className="h-8 w-8" aria-label="Quitar uno" onClick={() => setQty(i.slug, i.size, i.qty - 1)}>−</button>
                        <span className="w-6 text-center">{i.qty}</span>
                        <button className="h-8 w-8" aria-label="Añadir uno" onClick={() => setQty(i.slug, i.size, i.qty + 1)}>+</button>
                      </div>
                      <span>{money(i.price * i.qty)}</span>
                    </div>
                    <button className="self-start text-xs text-muted underline underline-offset-2" onClick={() => setQty(i.slug, i.size, 0)}>Eliminar</button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-3 border-t border-line px-7 pb-7 pt-5">
              <div className="flex justify-between text-sm"><span>Total</span><span>{money(total)}</span></div>
              <a href={whatsappUrl(message())} target="_blank" rel="noopener" className="btn btn-dark btn-lg gap-2">
                <WhatsAppIcon /> Enviar pedido por WhatsApp
              </a>
              <p className="text-xs leading-relaxed text-muted">
                Te confirmamos disponibilidad, entrega o retiro en tienda y forma de pago por WhatsApp.
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
