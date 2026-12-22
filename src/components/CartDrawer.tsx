'use client';
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { sized } from '@/lib/img';
import { CloseIcon, WhatsAppIcon } from './icons';
import { useStore } from './providers';
import { BOGO_PROMO, applyBogo, applyBundles, promoLine as promoName } from '@/config/promos';
import { allocate, picksLabel } from '@/lib/allocate';
import { STORE, freeShippingLeft, itbmsOf, money, whatsappUrl } from '@/config/store';
import { track } from '@/lib/analytics';
import { ecommerceParams, gaItem } from '@/lib/tracking';

/**
 * Cart drawer from the right. No payment gateway yet: "Enviar pedido" opens
 * WhatsApp with the order written out; staff confirm stock and payment there.
 */
export function CartDrawer({ cardPayments = false }: { cardPayments?: boolean }) {
  const { cartOpen, setCartOpen, cart, setQty } = useStore();
  const close = () => setCartOpen(false);

  // Lines saved before the cart stored a photo (or added before the product had one): look them up.
  type Found = { image: string | null; category: string | null; onSale?: boolean };
  const [found, setFound] = useState<Record<string, Found>>({});
  const missing = [...new Set(cart.filter(i => (!i.image || !i.category || i.onSale === undefined) && !(i.slug in found)).map(i => i.slug))].join(',');
  useEffect(() => {
    if (!cartOpen || !missing) return;
    let live = true;
    fetch(`/carrito/imagenes?s=${encodeURIComponent(missing)}`)
      .then(r => (r.ok ? r.json() : {}))
      .then((m: Record<string, Found>) => { if (live) setFound(f => ({ ...f, ...m })); })
      .catch(() => {});
    return () => { live = false; };
  }, [cartOpen, missing]);
  // GA4 view_cart: each time the drawer opens with something in it.
  const wasOpen = useRef(false);
  useEffect(() => {
    const opening = cartOpen && !wasOpen.current;
    wasOpen.current = cartOpen;
    if (!opening || !cart.length) return;
    track('view_cart', ecommerceParams(cart.map(i => gaItem({ sku: i.styleCode, name: i.name, price: i.price, qty: i.qty, size: i.size, category: i.category ?? found[i.slug]?.category }))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartOpen]);
  const imageOf = (i: (typeof cart)[number]) => sized(i.image ?? found[i.slug]?.image ?? null, 200);

  // Combo Navidad, bundles (3 x $119.99 shirts, 2 x $99 chinos…)
  const lines = cart.map(i => ({ category: i.category ?? found[i.slug]?.category, styleCode: i.styleCode, price: i.price, qty: i.qty, onSale: i.onSale ?? found[i.slug]?.onSale }));
  const promo = applyBundles(lines);
  const bogo = applyBogo(lines);
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const tax = itbmsOf(subtotal - promo.discount - bogo.discount);
  const total = Math.round((subtotal - promo.discount - bogo.discount + tax) * 100) / 100;
  // Free home delivery from $150 after discounts, before ITBMS (same rule as checkout).
  const shipLeft = freeShippingLeft(subtotal - promo.discount - bogo.discount);

  const message = () => {
    // Merged products: name the code(s) the units come from (oldest stock first).
    const ref = (i: (typeof cart)[number]) => {
      const { picks } = allocate(i.refs ?? [], i.qty);
      return picks.length ? picksLabel(picks) : i.styleCode;
    };
    const lines = cart.map(i => `• ${i.qty} × ${i.name} (Ref. ${ref(i)}), talla ${i.size}: ${money(i.price * i.qty)}`);
    const promoLine = [
      ...promo.results.filter(r => r.discount > 0).map(r => `${promoName(r.promo)}: −${money(r.discount)}`),
      ...(bogo.discount > 0 ? [`Promoción ${BOGO_PROMO.label}: −${money(bogo.discount)}`] : []),
    ];
    return ['Hola, quiero hacer este pedido:', ...lines, ...promoLine, `ITBMS (7%): ${money(tax)}`, `Total: ${money(total)}`, '¿Me confirman disponibilidad y forma de pago?'].join('\n');
  };

  return (
    <div className={`fixed inset-0 z-50 ${cartOpen ? '' : 'pointer-events-none'}`} aria-hidden={!cartOpen}>
      <div className={`absolute inset-0 bg-black/45 transition-opacity duration-300 ${cartOpen ? 'opacity-100' : 'opacity-0'}`} onClick={close} />
      <aside
        aria-label="Carrito"
        data-ga-region="cart"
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
                    {imageOf(i)
                      ? <img src={imageOf(i)!} alt={i.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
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
              {promo.results.filter(r => r.hint).map(r => (
                <p key={r.promo.id} className="m-0 bg-off px-3 py-2.5 text-[13px] font-semibold text-sale">{r.hint}</p>
              ))}
              {bogo.hint && (
                <p className="m-0 bg-off px-3 py-2.5 text-[13px] font-semibold text-sale">{bogo.hint}</p>
              )}
              {shipLeft != null && (
                <p className="m-0 text-[13px] text-muted">
                  {shipLeft > 0
                    ? <>Te faltan <span className="font-semibold text-ink">{money(shipLeft)}</span> para el envío gratis en {STORE.shippingArea}</>
                    : <span className="font-semibold text-ink">Envío gratis en {STORE.shippingArea}</span>}
                </p>
              )}
              <div className="flex justify-between text-[13px] text-muted"><span>Subtotal</span><span>{money(subtotal)}</span></div>
              {promo.results.filter(r => r.discount > 0).map(r => (
                <div key={r.promo.id} className="flex justify-between text-[13px] font-semibold text-sale">
                  <span>Promoción {r.promo.label}{r.sets > 1 ? ` (×${r.sets})` : ''}</span><span>−{money(r.discount)}</span>
                </div>
              ))}
              {bogo.discount > 0 && (
                <div className="flex justify-between text-[13px] font-semibold text-sale">
                  <span>Promoción {BOGO_PROMO.label}{bogo.pairs > 1 ? ` (×${bogo.pairs})` : ''}</span><span>−{money(bogo.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[13px] text-muted"><span>ITBMS (7%)</span><span>{money(tax)}</span></div>
              <div className="flex justify-between text-sm"><span>Total</span><span>{money(total)}</span></div>
              {cardPayments && (
                <Link href="/checkout" onClick={close} className="btn btn-dark btn-lg">Pagar con tarjeta</Link>
              )}
              <a href={whatsappUrl(message())} target="_blank" rel="noopener" className={`btn ${cardPayments ? 'btn-outline' : 'btn-dark'} btn-lg gap-2`}>
                <WhatsAppIcon /> {cardPayments ? 'Pedir por WhatsApp' : 'Enviar pedido por WhatsApp'}
              </a>
              <p className="text-xs leading-relaxed text-muted">
                {cardPayments
                  ? 'Paga con tarjeta de forma segura con PagueloFácil, o envíanos tu pedido por WhatsApp y te confirmamos disponibilidad y forma de pago.'
                  : 'Te confirmamos disponibilidad, entrega o retiro en tienda y forma de pago por WhatsApp.'}
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
