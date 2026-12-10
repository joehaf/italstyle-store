import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PaymentDeclinedEvent, PurchaseEvent } from '@/components/Analytics';
import { ClearCart } from '@/components/ClearCart';
import { money, storeAddress, whatsappUrl } from '@/config/store';
import { confirmPayment, getOrder, markFailed } from '@/lib/orders';
import { orderLabel } from '@/lib/payments/paguelofacil';

export const metadata: Metadata = { title: 'Tu pedido', robots: { index: false } };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/**
 * PagueloFácil sends the customer back here (RETURN_URL) with Oper / Estado.
 * Those values are only hints: the payment is confirmed with PagueloFácil's API.
 */
export default async function OrderPage({ params, searchParams }: Props) {
  const { id } = await params;
  const q = await searchParams;
  let order = await getOrder(id);
  if (!order) notFound();

  const oper = one(q.Oper).trim();
  if (order.status !== 'paid' && oper) order = (await confirmPayment(order, oper)).order;
  if (order.status === 'pending' && /denegad/i.test(one(q.Estado))) order = await markFailed(order);

  const label = orderLabel(order.number);
  const paid = order.status === 'paid';
  const failed = order.status === 'failed';
  const reason = one(q.Razon);
  const wa = whatsappUrl(`Hola, sobre mi pedido ${label} (${order.customer_name}).`);

  return (
    <section className="gutter mx-auto flex max-w-[760px] flex-col gap-8 pb-20 pt-12 md:px-10">
      {paid && <ClearCart />}
      {failed && <PaymentDeclinedEvent id={order.id} />}
      {paid && <PurchaseEvent id={order.id} orderNumber={label} total={order.total} tax={order.tax ?? 0} shipping={order.shipping}
        email={order.email} phone={order.phone}
        items={order.items.map(i => ({ slug: i.slug, sku: i.styleCode, size: i.size, name: i.name, price: i.price, qty: i.qty, category: i.category }))} />}
      <div className="flex flex-col gap-3">
        <span className="eyebrow">Pedido {label}</span>
        <h1 className="display m-0 text-[clamp(32px,4.5vw,52px)] leading-[1.05]">
          {paid ? '¡Gracias por tu compra!' : failed ? 'Tu pago no se completó' : 'Estamos confirmando tu pago'}
        </h1>
        <p className="m-0 text-[15px] leading-relaxed">
          {paid
            ? <>Recibimos tu pago. Te escribiremos por WhatsApp al {order.phone} para coordinar {order.delivery === 'pickup' ? 'el retiro en tienda' : 'la entrega'}. Guarda tu número de pedido: {label}.</>
            : failed
              ? <>El banco no aprobó el pago{reason ? ` (${reason})` : ''}. No se hizo ningún cargo. Puedes intentarlo de nuevo con otra tarjeta; tu carrito sigue guardado.</>
              : <>Si ya pagaste, la confirmación puede tardar unos segundos. Actualiza esta página en un momento o escríbenos por WhatsApp con tu número de pedido.</>}
        </p>
      </div>

      <div className="flex flex-col gap-4 bg-off p-6 text-[13px]">
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {order.items.map(i => (
            <li key={`${i.slug}|${i.size}`} className="flex justify-between gap-4">
              <span>{i.qty} × {i.name} · Talla {i.size}</span><span>{money(i.price * i.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1.5 border-t border-line pt-3">
          {order.discount > 0 && <div className="flex justify-between font-semibold text-sale"><span>Promociones</span><span>−{money(order.discount)}</span></div>}
          {!!order.code_discount && <div className="flex justify-between font-semibold text-sale"><span>Código {order.promo_code}</span><span>−{money(order.code_discount)}</span></div>}
          {!!order.tax && <div className="flex justify-between text-muted"><span>ITBMS (7%)</span><span>{money(order.tax)}</span></div>}
          <div className="flex justify-between text-muted"><span>Envío</span><span>{order.shipping ? money(order.shipping) : 'Gratis'}</span></div>
          <div className="flex justify-between text-base"><span>Total</span><span>{money(order.total)}</span></div>
        </div>
        <span className="text-muted">
          {order.delivery === 'pickup' ? `Retiro en tienda: ${storeAddress()}` : `Envío a: ${order.address ?? ''}`}
        </span>
      </div>

      <div className="flex flex-wrap gap-3">
        {failed && <Link href="/checkout" className="btn btn-dark">Intentar de nuevo</Link>}
        {!paid && !failed && <Link href={`/pedido/${order.id}`} className="btn btn-dark">Actualizar</Link>}
        <a href={wa} target="_blank" rel="noopener" className="btn btn-outline">Escríbenos por WhatsApp</a>
        {paid && <Link href="/" className="btn btn-outline">Seguir comprando</Link>}
      </div>
    </section>
  );
}
