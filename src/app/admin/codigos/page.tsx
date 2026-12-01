import { money } from '@/config/store';
import { requireAdmin } from '@/lib/admin/auth';
import { ordersDb } from '@/lib/orders';
import { codeStatus, type PromoCode } from '@/lib/promo-codes';
import { createCode, deleteCode, setCodeActive } from '../actions';

type Props = { searchParams: Promise<{ msg?: string }> };

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-PA', { timeZone: 'America/Panama', day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const STATUS: Record<string, string> = { activo: 'text-ink font-semibold', pausado: 'text-muted', programado: 'text-muted', vencido: 'text-sale', agotado: 'text-sale' };

export default async function CodesAdmin({ searchParams }: Props) {
  await requireAdmin();
  const { msg } = await searchParams;
  const db = ordersDb();
  let codes: PromoCode[] = [];
  let error: string | null = db ? null : 'Falta SUPABASE_SERVICE_ROLE_KEY en Vercel.';
  if (db) {
    const { data, error: e } = await db.from('promo_codes').select('*').order('created_at', { ascending: false });
    if (e) error = /promo_codes/.test(e.message) ? 'Ejecuta supabase/migrations/0007_codes_sections.sql en Supabase para usar los códigos.' : e.message;
    codes = (data ?? []) as PromoCode[];
  }

  return (
    <section className="gutter flex flex-col gap-6 py-8 md:px-10">
      <h1 className="display m-0 text-4xl leading-none">Códigos de descuento</h1>
      {msg && <p className="m-0 bg-white px-4 py-3 text-sm font-semibold" role="status">{msg}</p>}
      {error && <p className="m-0 text-sm font-semibold text-sale">{error}</p>}

      <form action={createCode} className="grid gap-x-5 gap-y-4 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <F name="code" label="Código" placeholder="EJ. BIENVENIDO10" required upper />
        <F name="percent" label="Descuento (%)" placeholder="10" required num />
        <F name="max_discount" label="Descuento máximo ($, opcional)" placeholder="25" num />
        <F name="min_subtotal" label="Compra mínima ($, opcional)" placeholder="100" num />
        <F name="starts" label="Desde (opcional)" type="date" />
        <F name="expires" label="Vence (incluido, opcional)" type="date" />
        <F name="max_uses" label="Usos máximos (opcional)" placeholder="50" num />
        <F name="note" label="Nota interna (opcional)" placeholder="Campaña Instagram" />
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="one_per_customer" className="accent-ink" /> Un uso por cliente (correo)</label>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="include_sale_items" defaultChecked className="accent-ink" /> Aplica también a artículos en oferta</label>
        <div className="flex items-end lg:col-span-2 lg:justify-end"><button className="btn btn-dark !min-h-10">Crear código</button></div>
        <p className="m-0 text-xs leading-relaxed text-muted sm:col-span-2 lg:col-span-4">
          El código se aplica en el pago con tarjeta, después de la promoción de camisas y antes del ITBMS. Las fechas son en hora de Panamá.
          La compra mínima se cuenta antes del ITBMS.
        </p>
      </form>

      {codes.length > 0 && (
        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[900px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.1em] text-muted">
                <th className="p-3">Código</th><th className="p-3">Descuento</th><th className="p-3">Máx.</th><th className="p-3">Mínimo</th>
                <th className="p-3">Vigencia</th><th className="p-3">Usos</th><th className="p-3">Reglas</th><th className="p-3">Estado</th><th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {codes.map(c => {
                const st = codeStatus(c);
                return (
                  <tr key={c.id} className="border-b border-line align-middle last:border-0">
                    <td className="p-3 font-mono font-semibold">{c.code}{c.note && <div className="font-sans text-[11px] font-normal text-muted">{c.note}</div>}</td>
                    <td className="p-3">{Number(c.percent)}%</td>
                    <td className="p-3">{c.max_discount != null ? money(Number(c.max_discount)) : '—'}</td>
                    <td className="p-3">{c.min_subtotal != null ? money(Number(c.min_subtotal)) : '—'}</td>
                    <td className="whitespace-nowrap p-3">{day(c.starts_at)} → {day(c.expires_at)}</td>
                    <td className="p-3">{c.uses}{c.max_uses != null ? ` / ${c.max_uses}` : ''}</td>
                    <td className="p-3 text-[11px] text-muted">{[c.one_per_customer && '1 por cliente', !c.include_sale_items && 'sin ofertas'].filter(Boolean).join(' · ') || '—'}</td>
                    <td className={`p-3 capitalize ${STATUS[st]}`}>{st}</td>
                    <td className="whitespace-nowrap p-3">
                      <form action={setCodeActive} className="inline">
                        <input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.active ? '0' : '1'} />
                        <button className="text-xs underline underline-offset-2">{c.active ? 'Pausar' : 'Activar'}</button>
                      </form>
                      <form action={deleteCode} className="ml-3 inline">
                        <input type="hidden" name="id" value={c.id} />
                        <button className="text-xs text-sale underline underline-offset-2">Eliminar</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function F({ name, label, placeholder, type = 'text', required, num, upper }: { name: string; label: string; placeholder?: string; type?: string; required?: boolean; num?: boolean; upper?: boolean }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <input name={name} type={type} required={required} placeholder={placeholder} inputMode={num ? 'decimal' : undefined}
        className={`input-line w-full bg-transparent ${upper ? 'uppercase' : ''}`} />
    </label>
  );
}
