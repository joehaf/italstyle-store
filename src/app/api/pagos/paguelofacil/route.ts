import { NextResponse, type NextRequest } from 'next/server';
import { confirmPayment, getOrderByNumber } from '@/lib/orders';
import { orderNumberIn } from '@/lib/payments/paguelofacil';

export const dynamic = 'force-dynamic';

/**
 * Webhook: PagueloFácil POSTs every transaction here (ask
 * customerservice@paguelofacil.com to set https://<site>/api/pagos/paguelofacil).
 * The body is not signed, so it is only a hint: the order is found from the
 * description ("Pedido DJ-1001") and the payment is re-checked with
 * PagueloFácil's API before anything changes.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  const text = await req.text();
  try { body = JSON.parse(text); }
  catch { body = Object.fromEntries(new URLSearchParams(text)); }

  const codOper = String(body.codOper ?? body.Oper ?? '').trim();
  const n = orderNumberIn(String(body.description ?? body.CDSC ?? ''));
  if (codOper && n) {
    const order = await getOrderByNumber(n);
    if (order) {
      const r = await confirmPayment(order, codOper);
      console.log(`[webhook] DJ-${n} ${codOper}: ${r.verified ? 'paid' : `not paid (${r.reason})`}`);
    }
  }
  // Always 200 so PagueloFácil doesn't keep retrying events that aren't ours.
  return NextResponse.json({ ok: true });
}
