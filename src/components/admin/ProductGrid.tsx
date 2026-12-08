'use client';
/* eslint-disable @next/next/no-img-element */

import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useTransition } from 'react';
import { gridRestore, gridUpdate, type GridSnapshot } from '@/app/admin/actions';
import { money } from '@/config/store';
import { sized } from '@/lib/img';
import {
  DEFAULT_FILTER, arrivalMonths, filterModels, hideLabels, onSale, onWeb,
  type GridColour, type GridFilter, type GridModel, type GridSort, type GridView,
} from '@/lib/admin/grid';

const PAGE = 120;
const VIEWS: Array<[GridView, string]> = [['web', 'En la web'], ['hidden', 'Ocultos'], ['all', 'Todos']];
const SORTS: Array<[GridSort, string]> = [['new', 'Más recientes'], ['old', 'Más antiguos'], ['stock', 'Más stock']];
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString('es-PA', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Go through the store by category, click the models (all their colours) or
 * single colours, and hide / show / put on sale in one go. The selection is
 * kept while changing category or filters; every change can be undone.
 */
export function ProductGrid({ models, categories, labelColumn }: {
  models: GridModel[];
  categories: Array<[string, string]>;
  labelColumn: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState<GridFilter>(DEFAULT_FILTER);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const [label, setLabel] = useState('');
  const [mode, setMode] = useState<'percent' | 'price'>('percent');
  const [value, setValue] = useState('');
  const [toast, setToast] = useState<{ ok: boolean; msg: string; undo?: GridSnapshot[] } | null>(null);
  const [busy, startTransition] = useTransition();
  const last = useRef<number | null>(null);

  const set = (patch: Partial<GridFilter>) => { setF(cur => ({ ...cur, ...patch })); setShown(PAGE); last.current = null; };
  const list = useMemo(() => filterModels(models, f), [models, f]);
  const counts = useMemo(() => {
    const n = new Map<string, number>();
    for (const m of filterModels(models, { ...f, category: '' })) n.set(m.category, (n.get(m.category) ?? 0) + 1);
    return n;
  }, [models, f]);
  const months = useMemo(() => arrivalMonths(models), [models]);
  const labels = useMemo(() => hideLabels(models), [models]);
  const byId = useMemo(() => new Map(models.flatMap(m => m.colours.map(c => [c.id, c] as const))), [models]);
  const modelOf = useMemo(() => new Map(models.flatMap(m => m.colours.map(c => [c.id, m.style] as const))), [models]);

  const selModels = new Set([...sel].map(id => modelOf.get(id)).filter(Boolean)).size;
  const inView = new Set(list.flatMap(m => m.shown.map(c => c.id)));
  const outside = [...sel].filter(id => !inView.has(id)).length;

  const toggleIds = (ids: string[], on?: boolean) => setSel(cur => {
    const next = new Set(cur);
    const add = on ?? !ids.every(id => next.has(id));
    for (const id of ids) add ? next.add(id) : next.delete(id);
    return next;
  });
  const clickModel = (i: number, e: React.MouseEvent) => {
    const ids = list[i].shown.map(c => c.id);
    if (e.shiftKey && last.current != null) {
      // Shift-click: every model between the last click and this one
      const [a, b] = [Math.min(last.current, i), Math.max(last.current, i)];
      toggleIds(list.slice(a, b + 1).flatMap(m => m.shown.map(c => c.id)), true);
    } else {
      toggleIds(ids);
    }
    last.current = i;
  };

  const run = (op: 'hide' | 'show' | 'sale' | 'unsale') => {
    const ids = [...sel];
    const undo: GridSnapshot[] = ids.map(id => byId.get(id)!).filter(Boolean)
      .map(c => ({ id: c.id, status: c.status, hiddenLabel: c.hiddenLabel, salePercent: c.salePercent, salePrice: c.salePrice }));
    startTransition(async () => {
      const r = await gridUpdate(ids, op, { label, mode, value: Number(value.replace(',', '.')) });
      setToast({ ...r, undo: r.ok ? undo : undefined });
      if (r.ok) { setSel(new Set()); if (op === 'hide') setLabel(''); router.refresh(); }
    });
  };
  const undo = () => {
    if (!toast?.undo) return;
    const prev = toast.undo;
    startTransition(async () => {
      const r = await gridRestore(prev);
      setToast(r);
      if (r.ok) router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-5 pb-40">
      {/* Filters */}
      <div className="flex flex-col gap-4 bg-white p-5">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <label className="flex min-w-[240px] flex-1 flex-col gap-1">
            <span className="text-xs text-muted">Buscar código, nombre o color</span>
            <input value={f.q} onChange={e => set({ q: e.target.value })} placeholder="ej. xuot, camisa lino" className="input-line w-full" />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted">Mostrar</span>
            <div className="flex">
              {VIEWS.map(([k, l]) => (
                <button key={k} type="button" onClick={() => set({ view: k, label: k === 'web' ? '' : f.label })}
                  className={`chip !rounded-none ${f.view === k ? 'chip-on' : 'bg-white'}`}>{l}</button>
              ))}
            </div>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Llegó a la tienda</span>
            <select value={f.until} onChange={e => set({ until: e.target.value })} className="input-line bg-transparent">
              <option value="">Cualquier fecha</option>
              {months.map(m => <option key={m} value={m}>hasta {monthName(m)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Orden</span>
            <select value={f.sort} onChange={e => set({ sort: e.target.value as GridSort })} className="input-line bg-transparent">
              {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-[13px]">
            <input type="checkbox" checked={f.saleOnly} onChange={e => set({ saleOnly: e.target.checked })} className="h-4 w-4 accent-ink" /> Solo en oferta
          </label>
          {f.view !== 'web' && (
            <label className="flex items-center gap-2 pb-2 text-[13px]">
              <input type="checkbox" checked={f.soldOut} onChange={e => set({ soldOut: e.target.checked })} className="h-4 w-4 accent-ink" /> Incluir agotados
            </label>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => set({ category: '' })} className={`chip ${!f.category ? 'chip-on' : 'bg-white'}`}>Todas</button>
          {categories.filter(([c]) => counts.has(c) || f.category === c).map(([c, l]) => (
            <button key={c} type="button" onClick={() => set({ category: c })} className={`chip ${f.category === c ? 'chip-on' : 'bg-white'}`}>
              {l} <span className="ml-1 opacity-60">{counts.get(c) ?? 0}</span>
            </button>
          ))}
        </div>

        {labels.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-xs text-muted">Etiquetas de ocultos:</span>
            {labels.map(([l, n]) => (
              <button key={l} type="button" onClick={() => set(f.label === l ? { label: '' } : { label: l, view: 'hidden' })}
                className={`chip ${f.label === l ? 'chip-on' : 'bg-white'}`}>{l} <span className="ml-1 opacity-60">{n}</span></button>
            ))}
          </div>
        )}
        {!labelColumn && (
          <p className="m-0 text-[13px] font-semibold text-sale">Para guardar etiquetas al ocultar, ejecuta <code>supabase/migrations/0008_hidden_labels.sql</code> en Supabase.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
        <span><strong>{list.length}</strong> modelos · {list.reduce((s, m) => s + m.shown.length, 0)} colores</span>
        <button type="button" className="underline underline-offset-2" onClick={() => toggleIds(list.flatMap(m => m.shown.map(c => c.id)), true)}>Seleccionar todo lo que se ve</button>
        {sel.size > 0 && <button type="button" className="underline underline-offset-2" onClick={() => setSel(new Set())}>Quitar selección</button>}
        <span className="text-muted">Clic en la foto = todo el modelo · clic en un color = solo ese color · Shift + clic = un rango</span>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6">
        {list.slice(0, shown).map((m, i) => (
          <Card key={m.style} m={m} sel={sel} onModel={e => clickModel(i, e)} onColour={id => toggleIds([id])} />
        ))}
      </div>
      {list.length > shown && (
        <button type="button" onClick={() => setShown(s => s + PAGE)} className="btn btn-outline self-center">Mostrar más ({list.length - shown})</button>
      )}
      {list.length === 0 && <p className="m-0 bg-white p-6 text-sm text-muted">No hay productos con estos filtros.</p>}

      {/* Actions on the selection */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white px-6 py-4 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        {toast && (
          <div className={`mb-3 flex flex-wrap items-center gap-4 text-[13px] font-semibold ${toast.ok ? '' : 'text-sale'}`} role="status">
            <span>{toast.msg}</span>
            {toast.undo && <button type="button" disabled={busy} onClick={undo} className="underline underline-offset-2">Deshacer</button>}
            <button type="button" onClick={() => setToast(null)} className="ml-auto text-muted" aria-label="Cerrar">×</button>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
          <span className="min-w-[150px] text-[13px]">
            <strong>{sel.size}</strong> {sel.size === 1 ? 'color' : 'colores'} de <strong>{selModels}</strong> {selModels === 1 ? 'modelo' : 'modelos'}
            {outside > 0 && <span className="block text-[11px] text-muted">{outside} fuera de esta vista</span>}
          </span>
          <label className="flex w-[180px] flex-col gap-1">
            <span className="text-xs text-muted">Etiqueta (opcional)</span>
            <input value={label} onChange={e => setLabel(e.target.value)} list="hide-labels" placeholder="ej. PV 2026 retirado" className="input-line w-full" />
            <datalist id="hide-labels">{labels.map(([l]) => <option key={l} value={l} />)}</datalist>
          </label>
          <button type="button" disabled={busy || !sel.size} onClick={() => run('hide')} className="btn btn-dark !min-h-10 !px-4 disabled:opacity-40">Ocultar de la web</button>
          <button type="button" disabled={busy || !sel.size} onClick={() => run('show')} className="btn btn-outline !min-h-10 !px-4 disabled:opacity-40">Mostrar</button>
          <span className="mx-1 h-8 w-px bg-line" aria-hidden="true" />
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Oferta</span>
            <select value={mode} onChange={e => setMode(e.target.value as 'percent' | 'price')} className="input-line bg-transparent">
              <option value="percent">% de descuento</option>
              <option value="price">Precio fijo ($)</option>
            </select>
          </label>
          <label className="flex w-[70px] flex-col gap-1">
            <span className="text-xs text-muted">Valor</span>
            <input value={value} onChange={e => setValue(e.target.value)} inputMode="decimal" placeholder="30" className="input-line w-full" />
          </label>
          <button type="button" disabled={busy || !sel.size || !value} onClick={() => run('sale')} className="btn btn-outline !min-h-10 !px-4 disabled:opacity-40">Poner oferta</button>
          <button type="button" disabled={busy || !sel.size} onClick={() => run('unsale')} className="btn btn-outline !min-h-10 !px-4 disabled:opacity-40">Quitar oferta</button>
          {busy && <span className="pb-2 text-[13px] text-muted">Guardando…</span>}
        </div>
      </div>
    </div>
  );
}

function Card({ m, sel, onModel, onColour }: {
  m: GridModel & { shown: GridColour[] };
  sel: Set<string>;
  onModel: (e: React.MouseEvent) => void;
  onColour: (id: string) => void;
}) {
  const picked = m.shown.filter(c => sel.has(c.id)).length;
  const all = picked === m.shown.length;
  const photo = m.shown.find(c => c.image) ?? m.colours.find(c => c.image);
  const hidden = m.shown.filter(c => c.status === 'hidden');
  const sale = m.shown.filter(onSale);
  const prices = m.shown.map(c => c.price).filter(p => p > 0);
  const regular = Math.max(0, ...m.shown.map(c => c.regular));
  const stock = m.shown.reduce((s, c) => s + c.stock, 0);
  const others = m.colours.length - m.shown.length;
  return (
    <div className={`flex flex-col bg-white ${picked ? 'outline outline-2 outline-ink' : ''}`}>
      <button type="button" onClick={onModel} className="relative block aspect-[3/4] w-full overflow-hidden bg-photo text-left" aria-pressed={all} aria-label={`Seleccionar ${m.name} (${m.shown.length} colores)`}>
        {photo?.image && <img src={sized(photo.image, 400)!} alt="" loading="lazy" className={`absolute inset-0 h-full w-full object-cover ${hidden.length === m.shown.length ? 'opacity-50 grayscale' : ''}`} />}
        <span className={`absolute left-2 top-2 flex h-6 w-6 items-center justify-center border text-sm font-bold ${picked ? 'border-ink bg-ink text-white' : 'border-ink/40 bg-white/90'}`}>
          {all ? '✓' : picked ? '–' : ''}
        </span>
        <span className="absolute right-2 top-2 flex flex-col items-end gap-1">
          {sale.length > 0 && <span className="bg-sale px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white">{sale.length === m.shown.length ? 'Oferta' : `${sale.length} en oferta`}</span>}
          {hidden.length > 0 && (
            <span className="max-w-[140px] truncate bg-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white">
              Oculto{hidden.length < m.shown.length ? ` (${hidden.length})` : ''}{hidden[0].hiddenLabel ? ` · ${hidden[0].hiddenLabel}` : ''}
            </span>
          )}
          {!photo && <span className="bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">Sin foto</span>}
        </span>
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-3 text-[12px]">
        <span className="line-clamp-2 text-[13px] leading-snug">{m.name}</span>
        <span className="flex items-center justify-between gap-2 text-muted">
          <span className="font-mono text-[11px]">{m.style}</span>
          <a href={`/producto/${photo?.slug ?? m.shown[0].slug}`} target="_blank" rel="noopener" className="underline underline-offset-2">Ver ↗</a>
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          {sale.length
            ? <><span className="font-semibold text-sale">{money(Math.min(...prices))}</span><span className="text-muted line-through">{money(regular)}</span></>
            : <span>{prices.length ? money(Math.min(...prices)) : '—'}</span>}
          <span className="ml-auto text-muted">Stock {stock}</span>
        </span>
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          {m.shown.map(c => (
            <button key={c.id} type="button" onClick={() => onColour(c.id)}
              title={`${c.colorLabel} · stock ${c.stock}${c.status === 'hidden' ? ` · oculto${c.hiddenLabel ? ` (${c.hiddenLabel})` : ''}` : onWeb(c) ? '' : ' · no se ve en la web'}${onSale(c) ? ` · oferta ${money(c.price)}` : ''}`}
              aria-pressed={sel.has(c.id)} aria-label={`Seleccionar color ${c.colorLabel}`}
              className={`relative h-5 w-5 overflow-hidden rounded-full border border-line ${sel.has(c.id) ? 'outline outline-2 outline-offset-2 outline-ink' : ''} ${c.status === 'hidden' ? 'opacity-40' : ''}`}
              style={{ background: c.hex }}>
              {c.status === 'hidden' && <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-px w-[130%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-ink" />}
            </button>
          ))}
          {others > 0 && <span className="text-[11px] text-muted">+{others} en otra vista</span>}
        </div>
      </div>
    </div>
  );
}
