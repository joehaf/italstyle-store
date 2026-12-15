'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOGO_PROMO } from '@/config/promos';
import { BARRIOS, DELIVERY_CITY, DELIVERY_COUNTRY, deliveryAddress, deliveryAreasText } from '@/config/barrios';
import { sized } from '@/lib/img';
import { money, whatsappUrl } from '@/config/store';
import { track, useTrackOnce } from '@/lib/analytics';
import { insight } from '@/lib/insights-client';
import { ecommerceParams, gaItem } from '@/lib/tracking';
import type { PricedCart } from '@/lib/checkout';
import { useStore } from './providers';

type Delivery = 'pickup' | 'shipping';
const TIER: Record<Delivery, string> = { shipping: 'domicilio', pickup: 'retiro_tienda' };

/**
 * Customer details + order summary. Amounts shown come from the server
 * (/api/checkout quote), the same calculation the order will be charged with.
 * "Pagar" sends the customer to PagueloFácil's secure page.
 */
export function CheckoutForm({ pickup, freeShippingFrom, shippingFee, shippingArea }: {
  pickup: string; freeShippingFrom: number | null; shippingFee: number | null; shippingArea: string;
}) {
  const { cart } = useStore();
  const [delivery, setDelivery] = useState<Delivery>('pickup');
  const [quote, setQuote] = useState<PricedCart | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // Promo code: what's typed, and the code currently applied to the quote.
  const [codeInput, setCodeInput] = useState('');
  const [code, setCode] = useState('');
  // The saved cart loads right after the first render; don't flash "empty" meanwhile.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLoaded(true), 0); return () => clearTimeout(t); }, []);
  const lines = useMemo(() => cart.map(i => ({ slug: i.slug, size: i.size, qty: i.qty })), [cart]);
  const key = JSON.stringify(lines) + delivery + code;

  // GA4 funnel. Items and value from the cart (prices before ITBMS, like the rest of the funnel).
  const ecommerce = (extra: Record<string, unknown> = {}) => ecommerceParams(cart.map(i =>
    gaItem({ sku: i.styleCode, name: i.name, price: i.price, qty: i.qty, size: i.size, category: i.category })), { ...extra, ...(quote?.code ? { coupon: quote.code } : {}) });
  useTrackOnce(loaded && cart.length ? 'begin' : null, () => {
    track('begin_checkout', ecommerce());
    insight('begin_checkout', { value: Math.round(cart.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100 });
  });
  const shippingSent = useRef<Delivery | null>(null);
  const sendShipping = (d: Delivery) => {
    if (shippingSent.current === d) return;
    shippingSent.current = d;
    track('add_shipping_info', ecommerce({ shipping_tier: TIER[d] }));
  };
  const chooseDelivery = (d: Delivery) => { setDelivery(d); sendShipping(d); };
  const paymentSent = useRef(false);
  const fail = (reason: string, extra: Record<string, unknown> = {}) => track('checkout_error', { error_reason: reason, ...extra });
  // Items that can't be bought any more (sold out, too few units…) block the payment: once per distinct problem.
  useTrackOnce(quote?.errors?.length ? `blocked|${quote.errors.join('|')}` : null, () => fail('cart_error'));
  // The browser stopped the submit (empty or invalid field): once per attempt, with the field's name only.
  const invalidAt = useRef(0);
  const onInvalid = (e: React.FormEvent<HTMLFormElement>) => {
    if (Date.now() - invalidAt.current < 1000) return;
    invalidAt.current = Date.now();
    const field = (e.target as HTMLInputElement).name;
    fail('validation_error', field ? { error_field: field } : {});
  };

  useEffect(() => {
    if (!lines.length) { setQuote(null); return; }
    let live = true;
    fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quote: true, lines, delivery, code }) })
      .then(r => r.json())
      .then(j => { if (live) setQuote(j.ok ? j.quote : null); })
      .catch(() => { if (live) fail('quote_error'); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    // The form passed the browser's checks: shipping (if never changed, the default) and payment step.
    if (!shippingSent.current) sendShipping(delivery);
    if (!paymentSent.current) { paymentSent.current = true; track('add_payment_info', ecommerce({ payment_type: 'tarjeta' })); }
    const f = new FormData(e.currentTarget);
    const customer = Object.fromEntries(['name', 'email', 'phone', 'notes'].map(k => [k, String(f.get(k) ?? '')]));
    // The address fields become one line for the order (country and city are fixed: delivery is only in the city).
    if (delivery === 'shipping') customer.address = deliveryAddress({ line: String(f.get('address_line') ?? ''), barrio: String(f.get('barrio') ?? ''), reference: String(f.get('reference') ?? '') });
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer: { ...customer, delivery }, lines, code: quote?.code ?? '', website: String(f.get('website') ?? '') }),
      });
      const j = await r.json();
      if (j.ok && j.url) { window.location.href = j.url; return; }
      setErrors(j.errors ?? ['No pudimos iniciar el pago.']);
      fail(typeof j.reason === 'string' ? j.reason : `http_${r.status}`, typeof j.code === 'string' ? { error_code: j.code } : {});
    } catch {
      setErrors(['No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.']);
      fail('network_error');
    }
    setBusy(false);
  };

  if (!loaded) return <div className="min-h-[300px]" />;
  if (!cart.length) {
    return (
      <div className="flex flex-col items-start gap-6">
        <p className="m-0 text-[15px]">Tu carrito está vacío.</p>
        <Link href="/coleccion/nuevos" className="btn btn-dark">Ver nuevos ingresos</Link>
      </div>
    );
  }

  const freeForAll = freeShippingFrom === 0;
  const price = freeForAll ? 'Gratis en todos los pedidos'
    : shippingFee == null ? null
    : freeShippingFrom == null ? money(shippingFee)
    : `${money(shippingFee)} · gratis desde $${freeShippingFrom}`;
  const shippingNote = `${price ?? `Gratis desde $${freeShippingFrom}`}. En zonas de ${shippingArea}: ${deliveryAreasText()}.`;
  const blocking = quote?.errors ?? [];

  return (
    <form onSubmit={submit} onInvalidCapture={onInvalid} className="grid gap-10 md:grid-cols-[1fr_400px] md:gap-14">
      <div className="flex flex-col gap-8">
        <fieldset className="m-0 flex flex-col gap-5 border-0 p-0">
          <legend className="label mb-5">Tus datos</legend>
          <Field name="name" label="Nombre y apellido" autoComplete="name" />
          <Field name="email" label="Correo electrónico" type="email" autoComplete="email" />
          <Field name="phone" label="Teléfono / WhatsApp" type="tel" autoComplete="tel" />
          {/* honeypot: hidden from people, bots fill it */}
          <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        </fieldset>

        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="label mb-5">Entrega</legend>
          <Choice checked={delivery === 'pickup'} onChange={() => chooseDelivery('pickup')} title="Retiro en tienda · Gratis" text={pickup} />
          <Choice checked={delivery === 'shipping'} onChange={() => chooseDelivery('shipping')} title={freeForAll ? 'Envío a domicilio · Gratis' : `Envío a domicilio · ${shippingArea}`} text={shippingNote} />
          {delivery === 'shipping' && (
            <div className="flex flex-col gap-5 pt-2">
              <div className="grid grid-cols-2 gap-5">
                <Fixed label="País" value={DELIVERY_COUNTRY} />
                <Fixed label="Ciudad" value={DELIVERY_CITY} />
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted">Zona de entrega</span>
                <select name="barrio" required defaultValue="" autoComplete="address-level3" className="input-line w-full bg-transparent">
                  <option value="" disabled>Elige tu zona</option>
                  {BARRIOS.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
                <span className="text-xs text-muted">
                  ¿Tu zona no está en la lista? <a className="underline" href={whatsappUrl('Hola, quiero saber si hacen entregas en mi zona.')} target="_blank" rel="noopener noreferrer">Escríbenos por WhatsApp</a> o retira gratis en tienda.
                </span>
              </label>
              <Field name="address_line" label="Dirección (calle, edificio o casa, apartamento)" autoComplete="address-line1" />
              <Field name="reference" label="Punto de referencia (opcional)" required={false} />
            </div>
          )}
        </fieldset>

        <Field name="notes" label="Notas del pedido (opcional)" required={false} />
      </div>

      <aside className="flex h-fit flex-col gap-5 bg-off p-6 md:sticky md:top-24">
        <span className="label">Tu pedido</span>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {cart.map(i => (
            <li key={`${i.slug}|${i.size}`} className="flex gap-3 text-[13px]">
              <div className="relative aspect-[3/4] w-14 shrink-0 overflow-hidden bg-photo">
                {i.image && <img src={sized(i.image, 200)!} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="leading-snug">{i.name}</span>
                <span className="text-muted">Talla {i.size} · {i.qty} ud.</span>
              </div>
              <span>{money(i.price * i.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1.5 border-t border-line pt-4">
          <div className="flex gap-2">
            <input value={codeInput} onChange={e => setCodeInput(e.target.value.toUpperCase())} placeholder="Código de descuento" aria-label="Código de descuento"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setCode(codeInput.trim()); } }}
              className="input-line min-w-0 flex-1 bg-transparent !py-2 text-[13px] uppercase" />
            {quote?.code
              ? <button type="button" onClick={() => { setCode(''); setCodeInput(''); }} className="text-xs underline underline-offset-2">Quitar</button>
              : <button type="button" onClick={() => setCode(codeInput.trim())} disabled={!codeInput.trim()} className="btn btn-outline !min-h-9 !px-4 !text-[11px] disabled:opacity-40">Aplicar</button>}
          </div>
          {code && quote?.codeError && <span className="text-xs font-semibold text-sale" role="alert">{quote.codeError}</span>}
          {quote?.code && <span className="text-xs text-muted">Código {quote.code} aplicado.</span>}
        </div>
        <div className="flex flex-col gap-2 border-t border-line pt-4 text-[13px]">
          <Row label="Subtotal" value={quote ? money(quote.subtotal) : '…'} />
          {quote?.promos?.map(p => <Row key={p.label} label={`Promoción ${p.label}`} value={`−${money(p.discount)}`} sale />)}
          {!!quote?.bogoDiscount && <Row label={`Promoción ${BOGO_PROMO.label}`} value={`−${money(quote.bogoDiscount)}`} sale />}
          {!!quote?.codeDiscount && <Row label={`Código ${quote.code}`} value={`−${money(quote.codeDiscount)}`} sale />}
          <Row label="ITBMS (7%)" value={quote ? money(quote.tax) : '…'} />
          <Row label="Envío" value={!quote ? '…' : quote.shipping ? money(quote.shipping) : 'Gratis'} />
          <div className="flex justify-between pt-2 text-base"><span>Total</span><span>{quote ? money(quote.total) : '…'}</span></div>
        </div>
        {[...blocking, ...errors].length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] font-semibold text-sale" role="alert">
            {[...new Set([...blocking, ...errors])].map(e => <li key={e}>{e}</li>)}
          </ul>
        )}
        <button type="submit" disabled={busy || !quote || blocking.length > 0} className="btn btn-dark btn-lg disabled:opacity-50">
          {busy ? 'Abriendo pago seguro…' : `Pagar ${quote ? money(quote.total) : ''}`}
        </button>
        <p className="m-0 text-xs leading-relaxed text-muted">
          Pagas en la página segura de PagueloFácil con tarjeta de crédito o débito (Visa, Mastercard). No guardamos los datos de tu tarjeta.
        </p>
      </aside>
    </form>
  );
}

function Field({ name, label, type = 'text', autoComplete, required = true }: { name: string; label: string; type?: string; autoComplete?: string; required?: boolean }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <input name={name} type={type} required={required} autoComplete={autoComplete} className="input-line w-full" />
    </label>
  );
}

function Choice({ checked, onChange, title, text }: { checked: boolean; onChange: () => void; title: string; text: string }) {
  return (
    <label className={`flex cursor-pointer gap-3 border p-4 ${checked ? 'border-ink' : 'border-line'}`}>
      <input type="radio" name="delivery" checked={checked} onChange={onChange} className="mt-1 accent-ink" />
      <span className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-[13px] text-muted">{text}</span>
      </span>
    </label>
  );
}

/** Country and city: shown, not editable (delivery is only within the city). */
function Fixed({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <span className="input-line w-full text-muted" aria-readonly="true">{value}</span>
    </div>
  );
}

function Row({ label, value, sale }: { label: string; value: string; sale?: boolean }) {
  return <div className={`flex justify-between ${sale ? 'font-semibold text-sale' : 'text-muted'}`}><span>{label}</span><span>{value}</span></div>;
}
