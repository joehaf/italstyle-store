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
      description: `Dan John Panamá · Pedido ${orderLabel(order.number)}`,
      returnUrl: `${origin}/pedido/${order.id}`,
      orderId: order.id,
    });
    if (link.code) await setLinkCode(order.id, link.code);
    return NextResponse.json({ ok: true, url: link.url, order: order.id });
  } catch (e) {
    console.error('[checkout]', e);
    return fail(['No pudimos iniciar el pago. Inténtalo de nuevo en unos minutos o escríbenos por WhatsApp.'], 502);
  }
}
