import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CustomerInput, OrderItem, PricedCart } from './checkout';
import { notifyOrderPaid } from './notify';
import { getTransaction, orderLabel, pfConfig, txPaysOrder, type PfConfig, type PfTx } from './payments/paguelofacil';

/**
 * Orders live in Supabase (migration 0003). Only this server code touches
 * them, with SUPABASE_SERVICE_ROLE_KEY (Vercel, server-only). The catalog
 * keeps using the public key.
 */

export interface Order {
  id: string; number: number; status: 'pending' | 'paid' | 'failed' | 'cancelled';
  customer_name: string; email: string; phone: string; delivery: 'pickup' | 'shipping';
  address: string | null; notes: string | null; items: OrderItem[];
  subtotal: number; discount: number; shipping: number; tax?: number; total: number;
  promo_code?: string | null; code_discount?: number;
  pf_env: string; pf_link_code: string | null; pf_cod_oper: string | null; pf_card: string | null;
  created_at: string; paid_at: string | null;
}

let client: SupabaseClient | null | undefined;
export function ordersDb(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  return client;
}

/** Card payments are offered only when both PagueloFácil and the orders table are configured. */
export function cardPaymentsReady(): boolean {
  return !!pfConfig() && !!ordersDb();
}

const num = (o: Record<string, unknown>) => ({
  ...o, subtotal: Number(o.subtotal), discount: Number(o.discount), shipping: Number(o.shipping), tax: Number(o.tax ?? 0), code_discount: Number(o.code_discount ?? 0), total: Number(o.total), number: Number(o.number),
}) as unknown as Order;

export async function insertOrder(c: CustomerInput, cart: PricedCart, env: PfConfig['env']): Promise<Order> {
  const db = ordersDb();
  if (!db) throw new Error('orders not configured');
  const row: Record<string, unknown> = {
    customer_name: c.name, email: c.email, phone: c.phone, delivery: c.delivery,
    address: c.delivery === 'shipping' ? c.address ?? null : null, notes: c.notes ?? null,
    items: cart.items, subtotal: cart.subtotal, discount: Math.round((cart.discount + cart.bogoDiscount) * 100) / 100, shipping: cart.shipping, tax: cart.tax, total: cart.total,
    promo_code: cart.code, code_discount: cart.codeDiscount,
    pf_env: env,
  };
  let { data, error } = await db.from('orders').insert(row).select('*').single();
  // Columns from newer migrations (0006 tax, 0007 promo codes) not there yet: save without them
  // (the total already includes everything).
  for (const col of ['tax', 'promo_code', 'code_discount']) {
    if (!error || !new RegExp(`\\b${col}\\b`).test(error.message)) continue;
    delete row[col];
    if (col === 'promo_code') delete row.code_discount;
    ({ data, error } = await db.from('orders').insert(row).select('*').single());
  }
  if (error) throw new Error(`insert order: ${error.message}`);
  return num(data);
}

export async function setLinkCode(id: string, code: string): Promise<void> {
  await ordersDb()?.from('orders').update({ pf_link_code: code, updated_at: new Date().toISOString() }).eq('id', id);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getOrder(id: string): Promise<Order | null> {
  const db = ordersDb();
  if (!db || !UUID.test(id)) return null;
  const { data } = await db.from('orders').select('*').eq('id', id).maybeSingle();
  return data ? num(data) : null;
}

export async function getOrderByNumber(n: number): Promise<Order | null> {
  const db = ordersDb();
  if (!db || !Number.isInteger(n)) return null;
  const { data } = await db.from('orders').select('*').eq('number', n).maybeSingle();
  return data ? num(data) : null;
}

/**
 * Ask PagueloFácil whether operation `codOper` paid this order; never trust
 * what the browser redirect or the webhook body claim. Marks the order paid
 * (once) when it did. Returns the order as it is afterwards.
 */
export async function confirmPayment(order: Order, codOper: string): Promise<{ order: Order; verified: boolean; reason: string }> {
  const cfg = pfConfig();
  const db = ordersDb();
  if (!cfg || !db || !codOper) return { order, verified: false, reason: 'not configured' };
  if (order.status === 'paid') return { order, verified: true, reason: 'already paid' };
  let tx: PfTx | null;
  try { tx = await getTransaction(cfg, codOper); }
  catch (e) { return { order, verified: false, reason: String(e) }; }
  if (!tx) return { order, verified: false, reason: 'transaction not found' };
  const check = txPaysOrder(tx, order);
  if (!check.ok) {
    console.warn(`[orders] ${orderLabel(order.number)} ${codOper}: not a payment of this order (${check.reason})`);
    return { order, verified: false, reason: check.reason };
  }
  const now = new Date().toISOString();
  const { data } = await db.from('orders')
    .update({ status: 'paid', paid_at: now, updated_at: now, pf_cod_oper: codOper, pf_card: String(tx.type ?? tx.cardType ?? '') || null, pf_last: tx })
    .eq('id', order.id).neq('status', 'paid').select('*').maybeSingle();
  // Only the call that actually marked it paid notifies (the return page and the webhook can both get here).
  if (data) {
    const paid = num(data);
    if (paid.promo_code) await db.rpc('use_promo_code', { c: paid.promo_code });   // count the use
    await notifyOrderPaid(paid, process.env.SITE_URL);
  }
  return { order: data ? num(data) : { ...order, status: 'paid' }, verified: true, reason: 'approved' };
}

/** The customer came back with "Denegada": keep it visible as failed (a new attempt makes a new order). */
export async function markFailed(order: Order): Promise<Order> {
  if (order.status !== 'pending') return order;
  const { data } = await ordersDb()!.from('orders')
    .update({ status: 'failed', updated_at: new Date().toISOString() })
    .eq('id', order.id).eq('status', 'pending').select('*').maybeSingle();
  return data ? num(data) : order;
}
