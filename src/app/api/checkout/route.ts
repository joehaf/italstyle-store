import { NextResponse, type NextRequest } from 'next/server';
import { getCatalog } from '@/lib/catalog';
import { priceCart, validateCustomer, type CheckoutLine } from '@/lib/checkout';
import { cardPaymentsReady, insertOrder, setLinkCode } from '@/lib/orders';
import { createPaymentLink, orderLabel, pfConfig } from '@/lib/payments/paguelofacil';

export const dynamic = 'force-dynamic';

const fail = (errors: string[], status = 400) => NextResponse.json({ ok: false, errors }, { status });

/**
 * Creates the order (prices from the catalog, not the browser) and a one-time
 * PagueloFácil payment link; the browser then goes to that link.
 */
export async function POST(req: NextRequest) {
  if (!cardPaymentsReady()) return fail(['El pago con tarjeta aún no está disponible. Usa WhatsApp para completar tu pedido.'], 503);
  let body: { customer?: Record<string, unknown>; lines?: CheckoutLine[]; website?: string; quote?: boolean; delivery?: string };
  try { body = await req.json(); } catch { return fail(['Solicitud inválida.']); }
  if (body.website) return fail(['Solicitud inválida.']);   // honeypot field: bots fill it

  // Quote: the exact amounts the order would have, without creating it.
  if (body.quote) {
    const q = priceCart(await getCatalog(), Array.isArray(body.lines) ? body.lines : [], body.delivery === 'shipping' ? 'shipping' : 'pickup');
    return NextResponse.json({ ok: true, quote: q });
  }

  const { value: customer, errors: customerErrors } = validateCustomer(body.customer ?? {});
  if (!customer) return fail(customerErrors);
  const lines = Array.isArray(body.lines) ? body.lines : [];
  const cart = priceCart(await getCatalog(), lines, customer.delivery);
  if (cart.errors.length) return fail(cart.errors, 409);

  const cfg = pfConfig()!;
  try {
    const order = await insertOrder(customer, cart, cfg.env);
    const origin = process.env.SITE_URL?.replace(/\/$/, '') || req.nextUrl.origin;
    const link = await createPaymentLink(cfg, {
      amount: order.total,
      tax: cart.tax,
      description: `Dan John Panama - Pedido ${orderLabel(order.number)}`,   // plain ASCII for the gateway
      returnUrl: `${origin}/pedido/${order.id}`,
      orderId: order.id,
    });
    if (link.code) await setLinkCode(order.id, link.code);
    return NextResponse.json({ ok: true, url: link.url, order: order.id });
  } catch (e) {
    console.error('[checkout]', e);
    // Short code for support (no secrets): DB = saving the order, PF-<n> = PagueloFácil's answer.
    const msg = String(e instanceof Error ? e.message : e);
    const code = msg.startsWith('insert order') ? 'DB' : (/PagueloFácil link: (\S+)/.exec(msg)?.[1] ?? 'X').replace(/^/, 'PF-');
    return NextResponse.json({
      ok: false, code,
      errors: [`No pudimos iniciar el pago (código ${code}). Inténtalo de nuevo en unos minutos o escríbenos por WhatsApp.`],
    }, { status: 502 });
  }
}
