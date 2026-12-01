import 'server-only';
import type { Coupon } from './checkout';
import { ordersDb } from './orders';

/** A promo code row (migration 0007). */
export interface PromoCode {
  id: string; code: string; percent: number; max_discount: number | null; min_subtotal: number | null;
  starts_at: string | null; expires_at: string | null; max_uses: number | null; uses: number;
  one_per_customer: boolean; include_sale_items: boolean; active: boolean; note: string | null; created_at: string;
}

export const normCode = (c: string) => c.trim().toUpperCase().replace(/\s+/g, '');

/** Status shown in the admin list. */
export function codeStatus(p: PromoCode, now = Date.now()): 'activo' | 'pausado' | 'programado' | 'vencido' | 'agotado' {
  if (!p.active) return 'pausado';
  if (p.starts_at && Date.parse(p.starts_at) > now) return 'programado';
  if (p.expires_at && Date.parse(p.expires_at) <= now) return 'vencido';
  if (p.max_uses != null && p.uses >= p.max_uses) return 'agotado';
  return 'activo';
}

/**
 * Look a code up and check it can be used now (and by this email, for
 * one-per-customer codes). The amount rules (minimum, cap) are priced in
 * priceCart.
 */
export async function loadCoupon(raw: string, email?: string): Promise<{ coupon: Coupon } | { error: string }> {
  const code = normCode(raw);
  const db = ordersDb();
  if (!code) return { error: 'Escribe un código.' };
  if (!db) return { error: 'Los códigos no están disponibles en este momento.' };
  const { data, error } = await db.from('promo_codes').select('*').eq('code', code).maybeSingle();
  if (error || !data) return { error: `El código ${code} no existe.` };
  const p = { ...data, percent: Number(data.percent), max_discount: data.max_discount == null ? null : Number(data.max_discount), min_subtotal: data.min_subtotal == null ? null : Number(data.min_subtotal) } as PromoCode;
  const status = codeStatus(p);
  if (status === 'pausado') return { error: `El código ${code} no está activo.` };
  if (status === 'programado') return { error: `El código ${code} aún no está vigente.` };
  if (status === 'vencido') return { error: `El código ${code} venció.` };
  if (status === 'agotado') return { error: `El código ${code} ya alcanzó su límite de usos.` };
  if (p.one_per_customer && email) {
    const { count } = await db.from('orders').select('id', { count: 'exact', head: true })
      .eq('status', 'paid').eq('promo_code', code).eq('email', email.trim().toLowerCase());
    if ((count ?? 0) > 0) return { error: `Ya usaste el código ${code}.` };
  }
  return { coupon: { code, percent: p.percent, maxDiscount: p.max_discount, minSubtotal: p.min_subtotal, includeSaleItems: p.include_sale_items } };
}
