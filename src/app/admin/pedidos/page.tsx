import Link from 'next/link';
import { SHIRT_PROMO } from '@/config/promos';
import { money } from '@/config/store';
import { requireAdmin } from '@/lib/admin/auth';
import { ordersDb, type Order } from '@/lib/orders';
import { orderLabel } from '@/lib/payments/paguelofacil';
import { setOrderFlag } from '../actions';

type Row = Order & { ifx_entered_at?: string | null; delivered_at?: string | null; pf_env?: string };
type Props = { searchParams: Promise<{ ver?: string }> };

const VIEWS: Array<[string, string]> = [
  ['por-hacer', 'Por hacer'], ['pagados', 'Pagados'], ['pendientes', 'Sin pagar'], ['todos', 'Todos'],
];

/** WhatsApp chat with the customer; 8-digit Panamá numbers get the 507 prefix. */
const waTo = (phone: string, text: string) => {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.length === 8 ? `507${d}` : d}?text=${encodeURIComponent(text)}`;
};

const fmt = (iso: string) => new Date(iso).toLocaleString('es-PA', { timeZone: 'America/Panama', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default async function OrdersAdmin({ searchParams }: Props) {
  await requireAdmin();
  const ver = (await searchParams).ver ?? 'por-hacer';
  const db = ordersDb();
  let orders: Row[] = [];
  let error: string | null = db ? null : 'Falta SUPABASE_SERVICE_ROLE_KEY en Vercel.';
  if (db) {
    let q = db.from('orders').select('*').order('created_at', { ascending: false }).limit(200);
    if (ver === 'pagados' || ver === 'por-hacer') q = q.eq('status', 'paid');
    if (ver === 'pendientes') q = q.in('status', ['pending', 'failed']);
    const { data, error: e } = await q;
    if (e) error = e.message;
    orders = ((data ?? []) as Row[]).map(o => ({ ...o, total: Number(o.total), subtotal: Number(o.subtotal), discount: Number(o.discount), shipping: Number(o.shipping) }));
    if (ver === 'por-hacer') orders = orders.filter(o => !o.ifx_entered_at || !o.delivered_at);
  }
  const hasFlags = orders.length === 0 || 'ifx_entered_at' in orders[0];

  return (
    <section className="gutter flex flex-col gap-6 py-8 md:px-10">
      <div className="flex flex-wrap items-baseline gap-4">
        <h1 className="display m-0 text-4xl leading-none">Pedidos</h1>
        <div className="flex flex-wrap gap-2">
          {VIEWS.map(([k, label]) => (
            <Link key={k} href={`/admin/pedidos?ver=${k}`} className={`chip ${ver === k ? 'chip-on' : 'bg-white'}`}>{label}</Link>
          ))}
        </div>
      </div>
      {ver === 'por-hacer' && <p className="m-0 text-[13px] text-muted">Pedidos pagados que aún no están ingresados en InterFuerza o entregados.</p>}
      {error && <p className="m-0 text-sm font-semibold text-sale">{error}</p>}
      {!hasFlags && <p className="m-0 text-sm font-semibold text-sale">Ejecuta <code>supabase/migrations/0004_admin.sql</code> en Supabase para poder marcar pedidos.</p>}
      {!error && orders.length === 0 && <p className="m-0 text-sm text-muted">No hay pedidos en esta vista.</p>}

      <div className="flex flex-col gap-4">
        {orders.map(o => (
          <article key={o.id} className="flex flex-col gap-4 bg-white p-5 md:p-6">
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-lg font-semibold">{orderLabel(o.number)}</span>
              <Status o={o} />
              <span className="text-[13px] text-muted">{fmt(o.created_at)}</span>
              {o.pf_env === 'sandbox' && <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Prueba</span>}
              <span className="ml-auto text-lg">{money(o.total)}</span>
            </header>

            <div className="grid gap-5 text-[13px] md:grid-cols-[1fr_1fr]">
              <div className="flex flex-col gap-1">
                <span className="label !text-[11px] text-muted">Cliente</span>
                <span>{o.customer_name}</span>
                <a className="underline underline-offset-2" href={waTo(o.phone, `Hola ${o.customer_name.split(' ')[0]}, te escribimos de Dan John sobre tu pedido ${orderLabel(o.number)}.`)} target="_blank" rel="noopener">{o.phone}</a>
                <a className="underline underline-offset-2" href={`mailto:${o.email}`}>{o.email}</a>
                <span className="mt-2">{o.delivery === 'pickup' ? 'Retiro en tienda' : `Envío: ${o.address ?? ''}`}</span>
                {o.notes && <span className="text-muted">Nota: {o.notes}</span>}
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="label !text-[11px] text-muted">Artículos</span>
                {o.items.map(i => (
                  <div key={`${i.slug}|${i.size}`} className="flex flex-col gap-0.5">
                    <div className="flex justify-between gap-3">
                      <span>{i.qty} × {i.name} <span className="text-muted">· Talla {i.size}</span></span>
                      <span>{money(i.price * i.qty)}</span>
                    </div>
                    {/* The InterFuerza code to take it from: for merged products, the oldest stock first */}
                    {(i.pick?.length ? i.pick : [{ ref: i.styleCode, item: null, qty: i.qty }]).map(pk => (
                      <span key={pk.ref} className={`text-[12px] ${pk.ref !== i.styleCode ? 'font-semibold' : 'text-muted'}`}>
                        Sacar: <span className="font-mono">{pk.ref}</span>{(i.pick?.length ?? 0) > 1 ? ` × ${pk.qty}` : ''}
                        {pk.item && <span className="font-normal text-muted"> ({pk.item})</span>}
                        {pk.ref !== i.styleCode && <span className="font-normal text-muted"> · en la web como {i.styleCode}</span>}
                      </span>
                    ))}
                  </div>
                ))}
                {o.discount > 0 && <div className="flex justify-between text-sale"><span>Promoción {SHIRT_PROMO.label}</span><span>−{money(o.discount)}</span></div>}
                {!!Number(o.code_discount ?? 0) && <div className="flex justify-between text-sale"><span>Código {o.promo_code}</span><span>−{money(Number(o.code_discount))}</span></div>}
                {!!Number(o.tax ?? 0) && <div className="flex justify-between text-muted"><span>ITBMS (7%)</span><span>{money(Number(o.tax))}</span></div>}
                <div className="flex justify-between text-muted"><span>Envío</span><span>{o.shipping ? money(o.shipping) : 'Gratis'}</span></div>
                {o.pf_cod_oper && <span className="text-muted">PagueloFácil: {o.pf_cod_oper}{o.pf_card ? ` · ${o.pf_card}` : ''}</span>}
              </div>
            </div>

            {o.status === 'paid' && hasFlags && (
              <footer className="flex flex-wrap gap-3 border-t border-line pt-4">
                <Flag o={o} field="ifx" done={o.ifx_entered_at} ver={ver} label="Ingresado en InterFuerza" />
                <Flag o={o} field="delivered" done={o.delivered_at} ver={ver} label={o.delivery === 'pickup' ? 'Retirado' : 'Entregado'} />
              </footer>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function Status({ o }: { o: Row }) {
  const map: Record<string, [string, string]> = {
    paid: ['Pagado', 'bg-ink text-white'], pending: ['Sin pagar', 'bg-photo-2 text-ink'],
    failed: ['Pago rechazado', 'bg-photo-2 text-sale'], cancelled: ['Cancelado', 'bg-photo-2 text-muted'],
  };
  const [label, cls] = map[o.status] ?? [o.status, 'bg-photo-2'];
  return <span className={`px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${cls}`}>{label}</span>;
}

function Flag({ o, field, done, ver, label }: { o: Row; field: 'ifx' | 'delivered'; done?: string | null; ver: string; label: string }) {
  return (
    <form action={setOrderFlag}>
      <input type="hidden" name="id" value={o.id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="on" value={done ? '0' : '1'} />
      <input type="hidden" name="back" value={`?ver=${ver}`} />
      <button className={`btn !min-h-10 !px-4 !text-[11px] ${done ? 'btn-dark' : 'btn-outline'}`} title={done ? 'Clic para desmarcar' : undefined}>
        {done ? `✓ ${label} · ${fmt(done)}` : `Marcar: ${label}`}
      </button>
    </form>
  );
}
