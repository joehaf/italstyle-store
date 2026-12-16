'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { BuyBoxProduct } from '@/lib/catalog-types';
import { BOGO_PROMO, CHRISTMAS_COMBO, bogoOn, comboFor, promoFor, promoMoney } from '@/config/promos';
import { STORE, freeShippingText, money, whatsappUrl, withItbms } from '@/config/store';
import { track, useTrackOnce } from '@/lib/analytics';
import { insight } from '@/lib/insights-client';
import { ecommerceParams, gaItem } from '@/lib/tracking';
import { ExchangeIcon, PinIcon, TruckIcon, WhatsAppIcon } from './icons';
import { FavButton } from './FavButton';
import { useStore } from './providers';

export function BuyBox({ p, crumb }: { p: BuyBoxProduct; crumb: { label: string; href: string } | null }) {
  const params = useSearchParams();
  const { addToCart, setCartOpen } = useStore();
  const promo = promoFor(p.category, p.styleCode);
  // static first render (same as the cached HTML), then today's date
  const [combo, setCombo] = useState(CHRISTMAS_COMBO.active && !!comboFor(p.category, 0) ? CHRISTMAS_COMBO : null);
  useEffect(() => setCombo(comboFor(p.category)), [p.category]);
  const pre = params.get('talla');
  const only = p.sizes.length === 1 && p.sizes[0].inStock ? p.sizes[0].size : null;
  const [size, setSize] = useState<string | null>(p.sizes.find(s => s.size === pre && s.inStock)?.size ?? only);
  const [nudge, setNudge] = useState(false);
  const chosen = p.sizes.find(s => s.size === size);
  const atStore = chosen ? chosen.atStore : p.sizes.some(s => s.atStore);
  const ship = freeShippingText();
  const [url, setUrl] = useState('');
  useEffect(() => setUrl(window.location.href.split('?')[0]), []);
  // GA4 view_item: once per product page.
  useTrackOnce(p.slug, () => {
    track('view_item', ecommerceParams([gaItem({ sku: p.styleCode, name: p.name, price: p.price, category: p.category })]));
    insight('product_view', { slug: p.slug, label: p.name, value: p.price });
  });

  const add = () => {
    if (!size) { setNudge(true); return; }
    addToCart({ slug: p.slug, name: p.name, size, price: p.price, styleCode: p.styleCode, image: p.image, category: p.category, refs: p.sizes.find(s => s.size === size)?.refs, onSale: !!p.compareAt });
    setCartOpen(true);
  };
  const waText = p.inStock
    ? `Hola, me interesa: ${p.name} (Ref. ${p.styleCode})${size ? `, talla ${size}` : ''}, ${money(p.price)}. ${url}`
    : `Hola, ¿me avisan cuando vuelva ${p.name} (Ref. ${p.styleCode})? ${url}`;

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Ruta" className="flex flex-wrap gap-2 text-xs text-muted">
        <Link href="/">Inicio</Link>
        {crumb && <><span>/</span><Link href={crumb.href}>{crumb.label}</Link></>}
      </nav>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-3">
          <h1 className="m-0 text-2xl font-normal leading-tight tracking-[0.01em]">{p.name}</h1>
          <FavButton className="-mr-2.5 -mt-2.5" size={20} item={{ slug: p.slug, name: p.name, price: p.price, image: p.image }} />
        </div>
        <span className="text-xs text-muted">Ref. {p.styleCode}</span>
        {p.compareAt ? (
          <span className="flex items-baseline gap-3 text-lg">
            <span className="font-semibold text-sale">{money(p.price)}</span>
            <span className="text-base text-muted line-through">{money(p.compareAt)}</span>
            {p.salePct && <span className="bg-sale px-1.5 py-0.5 text-[11px] font-semibold tracking-[0.08em] text-white">-{p.salePct}%</span>}
          </span>
        ) : <span className="text-lg">{money(p.price)}</span>}
        <span className="text-[11px] text-muted">Precio + ITBMS (7%) · {money(withItbms(p.price))} con ITBMS</span>
        {promo && (promo.collection ? (
          <Link href={`/coleccion/${promo.collection}`} className="self-start text-[13px] font-semibold text-sale">
            {promo.label} · Llévate {promo.qty} {promo.unit[1]} por {promoMoney(promo.price)}
          </Link>
        ) : (
          <span className="text-[13px] font-semibold text-sale">
            {promo.label} · Llévate {promo.qty} {promo.unit[1]} por {promoMoney(promo.price)}{promo.styles ? ' · combina los colores' : ''}
          </span>
        ))}
        {combo && (
          <Link href="/coleccion/corbatas-y-panuelos" className="self-start text-[13px] font-semibold text-sale">
            {combo.label} · Camisa + corbata + pañuelo por {promoMoney(combo.price)}
          </Link>
        )}
        {!p.compareAt && bogoOn() && (
          <span className="text-[13px] font-semibold text-sale">{BOGO_PROMO.banner} · en artículos a precio regular</span>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <span className="label !text-[11px]">Color: <span className="font-normal normal-case tracking-[0.04em]">{p.colorLabel}</span></span>
        <div className="flex gap-2.5">
          {p.swatches.map(s => {
            // With a size chosen: colours that don't come in that size are greyed out and crossed.
            const has = !size || s.current || !s.sizes || s.sizes.includes(size);
            const label = has ? s.label : `${s.label} · no hay talla ${size}`;
            return (
              <Link key={s.slug} href={`/producto/${s.slug}${size && has && !s.current ? `?talla=${encodeURIComponent(size)}` : ''}`}
                aria-label={label} title={label} aria-current={s.current ? 'true' : undefined}
                className={`relative h-8 w-8 overflow-hidden rounded-full border ${has ? '' : 'opacity-35'}`}
                style={{ background: s.hex, borderColor: s.current ? '#fff' : '#DDDDDD', boxShadow: s.current ? '0 0 0 1px #1C1C1C' : undefined }}>
                {!has && <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-px w-[130%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-ink" />}
              </Link>
            );
          })}
        </div>
      </div>

      {p.inStock ? (
        <>
          {!(p.sizes.length === 1 && only) && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className={`label !text-[11px] ${nudge && !size ? 'text-red-700' : ''}`}>{nudge && !size ? 'Elige tu talla' : 'Talla'}</span>
                <Link href="/guia-de-tallas" className="text-xs underline underline-offset-[3px]">Guía de tallas</Link>
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Talla">
                {p.sizes.map(s => (
                  <button key={s.size} className="size-btn" disabled={!s.inStock} aria-pressed={size === s.size}
                    onClick={() => { setSize(s.size); setNudge(false); if (size !== s.size) insight('size_select', { slug: p.slug, label: p.name, size: s.size }); }}>
                    {s.size}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button className="btn btn-dark btn-lg" onClick={add}>Añadir al carrito</button>
            <a className="btn btn-outline btn-lg gap-2" href={whatsappUrl(waText)} target="_blank" rel="noopener"><WhatsAppIcon />Comprar por WhatsApp</a>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <span className="label">Agotado</span>
          <a className="btn btn-outline btn-lg gap-2" href={whatsappUrl(waText)} target="_blank" rel="noopener"><WhatsAppIcon />Avísame cuando vuelva</a>
        </div>
      )}

      <div className="flex flex-col gap-2.5 text-[13px]">
        {ship && <span className="flex items-center gap-2.5"><TruckIcon />{ship}</span>}
        <span className="flex items-center gap-2.5"><ExchangeIcon />Cambio de talla gratis</span>
        {atStore && <span className="flex items-center gap-2.5"><PinIcon />Disponible en {STORE.store.name}</span>}
      </div>
    </div>
  );
}
