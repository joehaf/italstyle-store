/**
 * Checkout maths, shared by the server (the only place prices count) and
 * tests. Prices, stock and the 3 x $119 discount come from the catalog,
 * never from what the browser sends.
 */
import { applyBogo, applyBundles } from '@/config/promos';
import { STORE, itbmsOf } from '@/config/store';
import type { Catalog } from './catalog-types';
import { allocate, type Pick } from './allocate';

export interface CheckoutLine { slug: string; size: string; qty: number }
export interface OrderItem {
  slug: string; name: string; styleCode: string; size: string; qty: number; price: number; category: string;
  /** InterFuerza code(s) to take the units from (oldest stock first for merged products). */
  pick?: Pick[];
}
export type Delivery = 'pickup' | 'shipping';

export interface CustomerInput { name: string; email: string; phone: string; delivery: Delivery; address?: string; notes?: string }

/** A promo code that passed its checks (dates, uses…), ready to price. */
export interface Coupon { code: string; percent: number; maxDiscount: number | null; minSubtotal: number | null; includeSaleItems: boolean }

export interface PricedCart {
  items: OrderItem[];
  subtotal: number;
  /** Bundle promotions (3 x $119.99 shirts, 2 x $99 chinos…), all together. */
  discount: number;
  /** The same, one line per promotion, for the order summary. */
  promos: Array<{ label: string; discount: number }>;
  /** 2nd item 50% off (full-price items only). */
  bogoDiscount: number;
  /** Promo code applied (after the 3 x $119.99 promo, before ITBMS). */
  code: string | null;
  codeDiscount: number;
  /** Why the code doesn't apply to this cart (minimum purchase…). */
  codeError: string | null;
  shipping: number;
  /** ITBMS on the products after discounts (included in total). */
  tax: number;
  total: number;
  errors: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Shipping cost for an order total (after discount); null = shipping not offered for it. */
export function shippingFor(totalAfterDiscount: number, delivery: Delivery): number | null {
  if (delivery === 'pickup') return 0;
  const free = STORE.freeShippingFrom;
  if (free != null && totalAfterDiscount >= free) return 0;
  return STORE.shippingFee;
}

export function priceCart(catalog: Catalog, lines: CheckoutLine[], delivery: Delivery, coupon: Coupon | null = null): PricedCart {
  const errors: string[] = [];
  const items: OrderItem[] = [];
  for (const l of lines.slice(0, 30)) {
    const qty = Math.min(9, Math.max(0, Math.floor(Number(l.qty) || 0)));
    if (!qty) continue;
    const p = catalog.products.find(x => x.slug === l.slug);
    const size = p?.sizes.find(s => s.size === l.size);
    if (!p || !size) { errors.push(`Un artículo de tu carrito ya no está disponible (${l.slug}, talla ${l.size}).`); continue; }
    if (!size.inStock) { errors.push(`${p.name}, talla ${l.size}, se agotó.`); continue; }
    const { picks, short } = allocate(size.refs ?? [], qty);
    if (short > 0 && size.refs?.length) {
      errors.push(`${p.name}, talla ${l.size}: solo ${size.units === 1 ? 'queda 1 unidad' : `quedan ${size.units} unidades`}.`);
      continue;
    }
    items.push({ slug: p.slug, name: p.name, styleCode: p.styleCode, size: l.size, qty, price: p.price, category: p.category, pick: picks });
  }
  if (!items.length && !errors.length) errors.push('Tu carrito está vacío.');
  const subtotal = r2(items.reduce((s, i) => s + i.price * i.qty, 0));
  const bundles = applyBundles(items);
  const { discount } = bundles;
  const promos = bundles.results.filter(r => r.discount > 0).map(r => ({ label: r.promo.label, discount: r.discount }));
  // 2nd item 50%: only items at full price (the catalog says which are on sale).
  const onSale = (slug: string) => !!catalog.products.find(x => x.slug === slug)?.compareAt;
  const { discount: bogoDiscount } = applyBogo(items.map(i => ({ category: i.category, styleCode: i.styleCode, price: i.price, qty: i.qty, onSale: onSale(i.slug) })));
  // Promo code: % of what's left after the shirts promo, capped, optionally not on sale items.
  let codeDiscount = 0;
  let codeError: string | null = null;
  if (coupon && items.length) {
    const base = r2(subtotal - discount - bogoDiscount);
    if (coupon.minSubtotal != null && base < coupon.minSubtotal) {
      codeError = `El código ${coupon.code} es para compras desde $${coupon.minSubtotal.toFixed(2)} (antes de ITBMS).`;
    } else {
      const onSale = coupon.includeSaleItems ? 0 : items
        .filter(i => catalog.products.find(x => x.slug === i.slug)?.compareAt)
        .reduce((s, i) => s + i.price * i.qty, 0);
      const eligible = Math.max(0, base - onSale);
      codeDiscount = r2(eligible * coupon.percent / 100);
      if (coupon.maxDiscount != null) codeDiscount = Math.min(codeDiscount, coupon.maxDiscount);
      if (codeDiscount <= 0) codeError = `El código ${coupon.code} no aplica a artículos en oferta.`;
    }
  }
  const afterDiscount = r2(subtotal - discount - bogoDiscount - codeDiscount);
  const ship = shippingFor(afterDiscount, delivery);
  if (ship == null) {
    errors.push(`El envío a domicilio está disponible en compras desde $${STORE.freeShippingFrom}. Elige retiro en tienda o escríbenos por WhatsApp.`);
  }
  const shipping = ship ?? 0;
  const tax = itbmsOf(afterDiscount);
  const total = r2(afterDiscount + tax + shipping);
  if (items.length && total < 1) errors.push('El monto mínimo para pagar con tarjeta es $1.00.');
  const code = coupon && codeDiscount > 0 ? coupon.code : null;
  return { items, subtotal, discount, promos, bogoDiscount, code, codeDiscount: code ? codeDiscount : 0, codeError, shipping, tax, total, errors };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Trimmed, length-limited customer data, or the list of problems. */
export function validateCustomer(raw: Partial<Record<keyof CustomerInput, unknown>>): { value: CustomerInput | null; errors: string[] } {
  const s = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
  const value: CustomerInput = {
    name: s(raw.name, 120),
    email: s(raw.email, 160).toLowerCase(),
    phone: s(raw.phone, 40),
    delivery: raw.delivery === 'shipping' ? 'shipping' : 'pickup',
    address: s(raw.address, 400) || undefined,
    notes: s(raw.notes, 500) || undefined,
  };
  const errors: string[] = [];
  if (value.name.length < 3) errors.push('Escribe tu nombre completo.');
  if (!EMAIL.test(value.email)) errors.push('Revisa tu correo electrónico.');
  if (value.phone.replace(/\D/g, '').length < 7) errors.push('Revisa tu número de teléfono.');
  if (value.delivery === 'shipping' && (value.address ?? '').length < 8) errors.push('Escribe la dirección de entrega.');
  return { value: errors.length ? null : value, errors };
}
