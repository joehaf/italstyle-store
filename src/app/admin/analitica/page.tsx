import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { BARRIOS } from '@/config/barrios';
import { money } from '@/config/store';
import { requireAdmin } from '@/lib/admin/auth';
import { ordersDb } from '@/lib/orders';

/*
 * Admin → Analítica: the shop's own visit analytics (components/Insights.tsx →
 * /api/e → Supabase analytics_events). Everything comes from the database
 * functions in supabase/migrations/0009_analytics.sql as small JSON totals.
 */

type Props = { searchParams: Promise<{ dias?: string; visita?: string; solo?: string }> };

interface Dashboard {
  totals: { sessions: number; visitors: number; pages: number; avg_seconds: number; bounces: number; new_visitors: number };
  sources_by_day: Array<{ day: string; source: string; sessions: number }>;
  sources: Array<{ source: string; sessions: number; added: number; ordered: number }>;
  visitors_by_day: Array<{ day: string; new: number; returning: number }>;
  locations: Array<{ country: string | null; region: string | null; city: string | null; sessions: number; ordered: number }>;
  devices: Array<{ device: string; sessions: number }>;
  pages: Array<{ path: string; views: number; avg_seconds: number; exits: number }>;
  funnel: { sessions: number; viewed: number; sized: number; added: number; checkout: number; ordered: number };
  products_top: Product[];
  products_low: Product[];
  orders: { count: number; total: number };
  order_areas: Array<{ area: string; orders: number; total: number }>;
}
interface Product { slug: string; label: string | null; views: number; sized: number; added: number }
interface Visit {
  session_id: string; started: string; ended: string; source: string; device: string; country: string | null; region: string | null;
  city: string | null; is_new: boolean; pages: number; landing: string | null; exit_path: string | null;
  added: boolean; checkout: boolean; ordered: boolean; order_value: number;
}
interface Step {
  at: string; type: string; path: string | null; slug: string | null; label: string | null; size: string | null; value: number | null;
  seconds: number | null; source: string | null; referrer_host: string | null; utm_campaign: string | null;
  device: string | null; region: string | null; city: string | null; new_visitor: boolean | null;
}

const RANGES: Array<[string, string]> = [['1', 'Hoy'], ['7', '7 días'], ['30', '30 días'], ['90', '90 días']];

/** Traffic sources in a fixed order, each with its own colour (validated categorical palette, slots 1–8). */
const SOURCES = ['Directo', 'Instagram', 'Google (búsqueda)', 'Google Ads', 'WhatsApp', 'Facebook', 'TikTok', 'Otros'];
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const sourceKey = (s: string) => (SOURCES.includes(s) ? s : 'Otros');
const sourceColor = (s: string) => SERIES[SOURCES.indexOf(sourceKey(s))];

const PANAMA = 'America/Panama';
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: PANAMA });   // YYYY-MM-DD
const dayLabel = (k: string) => new Date(`${k}T12:00:00Z`).toLocaleDateString('es-PA', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const when = (iso: string) => new Date(iso).toLocaleString('es-PA', { timeZone: PANAMA, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const clock = (iso: string) => new Date(iso).toLocaleTimeString('es-PA', { timeZone: PANAMA, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const dur = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
const place = (l: { city: string | null; region: string | null; country: string | null }) =>
  [l.city, l.region, l.country && l.country !== 'PA' ? l.country : null].filter(Boolean).join(', ') || 'Desconocida';

/** The calendar days (Panama) of the period, oldest first. */
function daysOf(n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(Date.now() - i * 86_400_000)));
  return [...new Set(out)];
}

/** Start of the period: midnight in Panama (UTC-5), `days` calendar days back including today. */
function periodStart(days: number): Date {
  const today = dayKey(new Date());
  const start = new Date(`${today}T00:00:00-05:00`);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
}

export default async function AnalyticsAdmin({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const days = RANGES.some(([d]) => d === sp.dias) ? Number(sp.dias) : 30;
  const solo = ['cart', 'checkout', 'order'].includes(sp.solo ?? '') ? sp.solo! : null;
  const db = ordersDb();
  const from = periodStart(days).toISOString();
  const to = new Date(Date.now() + 60_000).toISOString();

  let error: string | null = db ? null : 'Falta SUPABASE_SERVICE_ROLE_KEY en Vercel.';
  let d: Dashboard | null = null;
  let visits: Visit[] = [];
  let journey: Step[] | null = null;
  if (db) {
    const [dash, list, jr] = await Promise.all([
      db.rpc('analytics_dashboard', { p_from: from, p_to: to, p_areas: BARRIOS }),
      db.rpc('analytics_sessions', { p_from: from, p_to: to, p_limit: 60, p_only: solo }),
      sp.visita ? db.rpc('analytics_journey', { p_session: sp.visita }) : Promise.resolve({ data: null, error: null }),
    ]);
    const e = dash.error ?? list.error ?? jr.error;
    if (e) error = /analytics_/.test(e.message) ? 'Falta ejecutar supabase/migrations/0009_analytics.sql en Supabase.' : e.message;
    d = (dash.data as Dashboard | null) ?? null;
    visits = (list.data as Visit[] | null) ?? [];
    journey = (jr.data as Step[] | null) ?? null;
  }
  const q = (over: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const all = { dias: String(days), solo, ...over };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return `/admin/analitica?${p}`;
  };

  return (
    <section className="gutter flex flex-col gap-8 py-8 md:px-10">
      <div className="flex flex-wrap items-baseline gap-4">
        <h1 className="display m-0 text-4xl leading-none">Analítica</h1>
        <nav className="flex flex-wrap gap-2" aria-label="Periodo">
          {RANGES.map(([v, label]) => (
            <Link key={v} href={q({ dias: v, visita: null })} className={`chip ${String(days) === v ? 'chip-on' : 'bg-white'}`}>{label}</Link>
          ))}
        </nav>
      </div>
      <p className="m-0 max-w-[760px] text-[13px] text-muted">
        Visitas medidas por la propia tienda: anónimas (un número al azar por navegador), sin tu equipo de administración ni robots.
        Ubicación aproximada según la conexión (ciudad), nunca GPS. Los visitantes que eligen «No medir mis visitas» no aparecen.
      </p>
      {error && <p className="m-0 bg-white px-4 py-3 text-sm font-semibold text-sale">{error}</p>}

      {d && (
        <>
          {/* Headline numbers */}
          <div className="grid grid-cols-2 gap-px bg-line md:grid-cols-6">
            <Stat label="Visitas" value={d.totals.sessions} />
            <Stat label="Visitantes" value={d.totals.visitors} hint={`${d.totals.new_visitors} nuevos`} />
            <Stat label="Páginas vistas" value={d.totals.pages} hint={d.totals.sessions ? `${(d.totals.pages / d.totals.sessions).toFixed(1)} por visita` : undefined} />
            <Stat label="Duración media" value={dur(d.totals.avg_seconds)} />
            <Stat label="Rebote" value={pct(d.totals.bounces, d.totals.sessions)} hint="visitas de 1 página" />
            <Stat label="Pedidos pagados" value={d.orders.count} hint={money(Number(d.orders.total))} />
          </div>

          <Card title="Fuentes de las visitas por día" note="De dónde llega cada visita: etiquetas UTM, clic de anuncio o página anterior. WhatsApp e Instagram a menudo no dicen de dónde vienen y cuentan como «Directo»: usa enlaces con ?utm_source=whatsapp o ?utm_source=instagram.">
            <SourcesChart days={daysOf(days)} rows={d.sources_by_day} />
            <Table head={['Fuente', 'Visitas', 'Añadieron al carrito', 'Compraron']} right={[1, 2, 3]}
              rows={d.sources.map(s => [<Swatch key="s" color={sourceColor(s.source)} label={s.source} />, s.sessions, `${s.added} (${pct(s.added, s.sessions)})`, `${s.ordered} (${pct(s.ordered, s.sessions)})`])} />
          </Card>

          <Card title="Visitantes nuevos y recurrentes" note="Nuevo: primera visita de ese navegador. Recurrente: ya había visitado la tienda antes.">
            <NewReturningChart days={daysOf(days)} rows={d.visitors_by_day} />
          </Card>

          <div className="grid gap-8 lg:grid-cols-2">
            <Card title="Ubicación de las visitas" note="Ciudad y provincia aproximadas según la conexión a internet.">
              <Table head={['Lugar', 'Visitas', 'Compraron']} right={[1, 2]}
                rows={d.locations.map(l => [place(l), l.sessions, l.ordered])} empty="Sin visitas todavía." />
            </Card>
            <Card title="Zonas de entrega de los compradores" note="Pedidos pagados del periodo, según la zona elegida al pagar.">
              <Table head={['Zona', 'Pedidos', 'Total']} right={[1, 2]}
                rows={d.order_areas.map(a => [a.area, a.orders, money(Number(a.total))])} empty="Sin pedidos pagados en este periodo." />
              <div className="mt-6">
                <Table head={['Dispositivo', 'Visitas']} right={[1]}
                  rows={d.devices.map(x => [x.device[0].toUpperCase() + x.device.slice(1), `${x.sessions} (${pct(x.sessions, d!.totals.sessions)})`])} />
              </div>
            </Card>
          </div>

          <Card title="Embudo de compra" note="Visitas que llegaron a cada paso. El porcentaje compara con el paso anterior.">
            <Funnel f={d.funnel} />
          </Card>

          <div className="grid gap-8 lg:grid-cols-2">
            <Card title="Productos más vistos">
              <ProductTable rows={d.products_top} empty="Sin productos vistos todavía." />
            </Card>
            <Card title="Muy vistos, poco añadidos" note="Productos con 5 o más visitas, de menos a más añadidos al carrito: revisa precio, fotos, tallas disponibles o descripción.">
              <ProductTable rows={d.products_low} empty="Aún no hay productos con 5 visitas o más." />
            </Card>
          </div>

          <Card title="Páginas" note="Tiempo medio: segundos con la página visible. Salidas: visitas que terminaron en esa página.">
            <Table head={['Página', 'Vistas', 'Tiempo medio', 'Salidas']} right={[1, 2, 3]}
              rows={d.pages.map(p => [<span key="p" className="break-all">{p.path}</span>, p.views, dur(p.avg_seconds), `${p.exits} (${pct(p.exits, p.views)})`])} empty="Sin páginas vistas todavía." />
          </Card>
        </>
      )}

      {db && !error && (
        <Card title="Recorridos de las visitas" note="Las visitas más recientes del periodo. Abre una para ver cada paso, con la hora.">
          <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filtrar visitas">
            {([[null, 'Todas'], ['cart', 'Añadieron al carrito'], ['checkout', 'Iniciaron el pago'], ['order', 'Compraron']] as Array<[string | null, string]>).map(([v, label]) => (
              <Link key={label} href={q({ solo: v, visita: null })} className={`chip ${solo === v ? 'chip-on' : 'bg-white'}`}>{label}</Link>
            ))}
          </nav>
          {journey && sp.visita && <Journey steps={journey} close={q({ visita: null })} />}
          <Table head={['Inicio', 'Fuente', 'Lugar · dispositivo', 'Páginas', 'Duración', 'Resultado', '']} right={[3, 4]}
            rows={visits.map(v => [
              when(v.started),
              <Swatch key="s" color={sourceColor(v.source)} label={v.source} />,
              `${place(v)} · ${v.device}${v.is_new ? ' · nuevo' : ''}`,
              v.pages,
              dur((new Date(v.ended).getTime() - new Date(v.started).getTime()) / 1000),
              v.ordered ? `Compró ${money(Number(v.order_value))}` : v.checkout ? 'Inició el pago' : v.added ? 'Añadió al carrito' : '—',
              <Link key="l" href={`${q({ visita: v.session_id })}#recorrido`} className="underline underline-offset-2">Ver recorrido</Link>,
            ])} empty="Sin visitas en este periodo." />
        </Card>
      )}
    </section>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 bg-white p-5 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="label m-0">{title}</h2>
        {note && <p className="m-0 text-xs leading-relaxed text-muted">{note}</p>}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 bg-white p-4">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />{label}</span>;
}

function Table({ head, rows, right = [], empty }: { head: string[]; rows: ReactNode[][]; right?: number[]; empty?: string }) {
  if (!rows.length) return <p className="m-0 text-[13px] text-muted">{empty ?? 'Sin datos.'}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr>{head.map((h, i) => <th key={i} className={`border-b border-line px-2 py-2 text-xs font-semibold text-muted ${right.includes(i) ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line/60">
              {r.map((c, j) => <td key={j} className={`px-2 py-2 align-top ${right.includes(j) ? 'text-right tabular-nums' : ''}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Vertical bars per day, stacked by series; native tooltips per segment; a 2px gap between segments. */
function StackedDays({ days, series, value, colors, labels }: {
  days: string[]; series: string[]; value: (day: string, s: string) => number; colors: string[]; labels?: string[];
}) {
  const totals = days.map(day => series.reduce((t, s) => t + value(day, s), 0));
  const max = Math.max(1, ...totals);
  const every = Math.ceil(days.length / 10);
  const used = series.filter(s => days.some(day => value(day, s) > 0));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {used.map(s => <Swatch key={s} color={colors[series.indexOf(s)]} label={labels?.[series.indexOf(s)] ?? s} />)}
      </div>
      <div className="flex items-end gap-[2px] border-b border-line" style={{ height: 160 }} role="img"
        aria-label={`Visitas por día, máximo ${max}`}>
        {days.map((day, i) => (
          <div key={day} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-[2px]" title={`${dayLabel(day)}: ${totals[i]}`}>
            {series.map((s, k) => {
              const v = value(day, s);
              if (!v) return null;
              const top = series.slice(0, k).every(x => !value(day, x));   // the first segment drawn is the top one
              return (
                <div key={s} title={`${dayLabel(day)} · ${labels?.[k] ?? s}: ${v}`}
                  style={{ height: `${(v / max) * 100}%`, background: colors[k], borderRadius: top ? '4px 4px 0 0' : 0, minHeight: 2 } as CSSProperties} />
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex gap-[2px] text-[10px] text-muted">
        {days.map((day, i) => <span key={day} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{i % every === 0 ? dayLabel(day) : ''}</span>)}
      </div>
    </div>
  );
}

function SourcesChart({ days, rows }: { days: string[]; rows: Dashboard['sources_by_day'] }) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = `${r.day}|${sourceKey(r.source)}`;
    map.set(k, (map.get(k) ?? 0) + r.sessions);
  }
  return <StackedDays days={days} series={SOURCES} colors={SERIES} value={(day, s) => map.get(`${day}|${s}`) ?? 0} />;
}

function NewReturningChart({ days, rows }: { days: string[]; rows: Dashboard['visitors_by_day'] }) {
  const byDay = new Map(rows.map(r => [r.day, r]));
  return (
    <StackedDays days={days} series={['new', 'returning']} labels={['Nuevos', 'Recurrentes']} colors={[SERIES[0], SERIES[1]]}
      value={(day, s) => Number((byDay.get(day) as Record<string, unknown> | undefined)?.[s] ?? 0)} />
  );
}

function Funnel({ f }: { f: Dashboard['funnel'] }) {
  const steps: Array<[string, number]> = [
    ['Visitas', f.sessions], ['Vieron un producto', f.viewed], ['Eligieron talla', f.sized],
    ['Añadieron al carrito', f.added], ['Iniciaron el pago', f.checkout], ['Compraron', f.ordered],
  ];
  const max = Math.max(1, f.sessions);
  return (
    <div className="flex flex-col gap-2.5">
      {steps.map(([label, n], i) => (
        <div key={label} className="grid grid-cols-[150px_1fr_110px] items-center gap-3 text-[13px] max-sm:grid-cols-[110px_1fr_90px]">
          <span>{label}</span>
          <div className="h-6 bg-off">
            <div className="h-full rounded-r" style={{ width: `${(n / max) * 100}%`, minWidth: n ? 2 : 0, background: 'var(--color-ink)' }} title={`${label}: ${n}`} />
          </div>
          <span className="text-right tabular-nums">{n}{i > 0 && <span className="text-muted"> · {pct(n, steps[i - 1][1])}</span>}</span>
        </div>
      ))}
    </div>
  );
}

function ProductTable({ rows, empty }: { rows: Product[]; empty: string }) {
  return (
    <Table head={['Producto', 'Visitas', 'Talla', 'Carrito']} right={[1, 2, 3]} empty={empty}
      rows={rows.map(p => [
        <Link key="p" href={`/producto/${p.slug}`} target="_blank" className="underline-offset-2 hover:underline">{p.label ?? p.slug}</Link>,
        p.views, p.sized, `${p.added} (${pct(p.added, p.views)})`,
      ])} />
  );
}

const STEP: Record<string, (s: Step) => string> = {
  page_view: s => `Abrió ${s.path ?? ''}`,
  page_time: s => `${dur(s.seconds ?? 0)} en ${s.path ?? ''}`,
  product_view: s => `Vio el producto ${s.label ?? s.slug ?? ''}`,
  size_select: s => `Eligió talla ${s.size ?? ''} · ${s.label ?? s.slug ?? ''}`,
  add_to_cart: s => `Añadió al carrito ${s.label ?? s.slug ?? ''}${s.size ? `, talla ${s.size}` : ''}${s.value != null ? ` · ${money(Number(s.value))}` : ''}`,
  begin_checkout: s => `Inició el pago${s.value != null ? ` · ${money(Number(s.value))}` : ''}`,
  order_placed: s => `Compró${s.value != null ? ` · ${money(Number(s.value))}` : ''}`,
};

function Journey({ steps, close }: { steps: Step[]; close: string }) {
  if (!steps.length) return <p className="m-0 text-[13px] text-muted">Esa visita no tiene pasos.</p>;
  const first = steps.find(s => s.source) ?? steps[0];
  const where = steps.find(s => s.city || s.region);
  const strong = new Set(['add_to_cart', 'begin_checkout', 'order_placed']);
  return (
    <div id="recorrido" className="mb-6 flex flex-col gap-3 border border-ink p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-sm">
          Visita del {when(steps[0].at)} · {first.source ?? 'Directo'}{first.referrer_host ? ` (${first.referrer_host})` : ''}
          {first.utm_campaign ? ` · campaña ${first.utm_campaign}` : ''}
        </strong>
        <Link href={close} className="text-xs underline underline-offset-2">Cerrar</Link>
      </div>
      <span className="text-xs text-muted">
        {[where ? place({ city: where.city, region: where.region, country: null }) : null, steps.find(s => s.device)?.device, first.new_visitor ? 'primera visita' : first.new_visitor === false ? 'ya había visitado' : null].filter(Boolean).join(' · ')}
      </span>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
        {steps.map((s, i) => (
          <li key={i} className={`grid grid-cols-[72px_1fr] gap-3 ${s.type === 'page_time' ? 'text-muted' : ''} ${strong.has(s.type) ? 'font-semibold' : ''}`}>
            <span className="tabular-nums text-muted">{clock(s.at)}</span>
            <span className="break-words">{(STEP[s.type] ?? (() => s.type))(s)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
