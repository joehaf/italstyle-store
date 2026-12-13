'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { checkPassword, endSession, requireAdmin, startSession } from '@/lib/admin/auth';
import { getCatalog, invalidateCatalog, pagesShowing, reloadCatalog } from '@/lib/catalog';
import type { Catalog } from '@/lib/catalog-types';
import { ordersDb } from '@/lib/orders';

export async function login(form: FormData) {
  const ok = checkPassword(String(form.get('password') ?? ''));
  if (!ok) {
    await new Promise(r => setTimeout(r, 800));   // slow down guessing
    redirect('/admin/login?error=1');
  }
  await startSession();
  redirect('/admin/pedidos');
}

export async function logout() {
  await endSession();
  redirect('/admin/login');
}

const back = (form: FormData, base: string) => {
  const q = String(form.get('back') ?? '');
  return q.startsWith('?') || q === '' ? `${base}${q}` : base;
};
const withMsg = (url: string, msg: string) => `${url}${url.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}`;

// ─── Orders ─────────────────────────────────────────────────────────────────

export async function setOrderFlag(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id') ?? '');
  const field = form.get('field') === 'delivered' ? 'delivered_at' : 'ifx_entered_at';
  const on = form.get('on') === '1';
  const db = ordersDb();
  if (db && id) {
    await db.from('orders').update({ [field]: on ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', id);
  }
  revalidatePath('/admin/pedidos');
  redirect(back(form, '/admin/pedidos'));
}

// ─── Refreshing the website ─────────────────────────────────────────────────

/**
 * After products change, rebuild only the pages that show them (each rebuild is
 * a Vercel ISR write): see pagesShowing. Every page when the menu changes, when
 * the change is very large, or when the products can't be looked up.
 */
/**
 * Tell every server the catalog changed (store_settings.updated_at): each keeps
 * its downloaded copy until this stamp moves (lib/catalog.ts). Before any refresh.
 */
async function touchCatalog() {
  const { error } = await ordersDb()?.from('store_settings').update({ updated_at: new Date().toISOString() }).eq('id', 1) ?? { error: null };
  if (error) console.error('[admin] catalog stamp', error.message);
}

async function refreshProducts(ids: string[], before: Catalog) {
  await touchCatalog();
  const db = ordersDb();
  const rows: Array<{ slug: string; style_code: string }> = [];
  for (let i = 0; db && i < ids.length; i += 100) {
    const { data } = await db.from('products').select('slug, style_code').in('id', ids.slice(i, i + 100));
    rows.push(...((data ?? []) as typeof rows));
  }
  const pages = rows.length ? pagesShowing(before, await reloadCatalog(), rows.map(r => r.slug), rows.map(r => r.style_code)) : null;
  if (!pages || pages.length > 200) { invalidateCatalog(); revalidatePath('/', 'layout'); return; }
  for (const path of pages) revalidatePath(path);
}

/** A hand-edited section lives on one page: home ("inicio-…") or its collection. */
async function refreshSection(section: string) {
  await touchCatalog();
  invalidateCatalog();
  revalidatePath(section.startsWith('inicio') ? '/' : `/coleccion/${section}`);
}

// ─── Sales ──────────────────────────────────────────────────────────────────

async function updateProducts(ids: string[], patch: Record<string, number | null>): Promise<string | null> {
  const db = ordersDb();
  if (!db) return 'Falta SUPABASE_SERVICE_ROLE_KEY.';
  const before = await getCatalog();
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await db.from('products').update(patch).in('id', ids.slice(i, i + 100));
    if (error) return /sale_/.test(error.message) ? 'Falta ejecutar la migración 0004_admin.sql en Supabase.' : error.message;
  }
  await refreshProducts(ids, before);
  return null;
}

export async function applySale(form: FormData) {
  await requireAdmin();
  const ids = form.getAll('ids').map(String).filter(Boolean);
  const mode = form.get('mode') === 'price' ? 'price' : 'percent';
  const value = Number(String(form.get('value') ?? '').replace(',', '.'));
  const to = back(form, '/admin/productos');
  if (!ids.length) redirect(withMsg(to, 'Selecciona al menos un producto.'));
  if (!Number.isFinite(value) || value <= 0 || (mode === 'percent' && value >= 100)) {
    redirect(withMsg(to, mode === 'percent' ? 'El descuento debe estar entre 1 y 99 %.' : 'Escribe un precio de oferta válido.'));
  }
  const patch = mode === 'percent'
    ? { sale_percent: Math.round(value * 100) / 100, sale_price: null }
    : { sale_price: Math.round(value * 100) / 100, sale_percent: null };
  const err = await updateProducts(ids, patch);
  redirect(withMsg(to, err ?? `Oferta aplicada a ${ids.length} producto${ids.length === 1 ? '' : 's'}. Se verá en la web en 1–2 minutos.`));
}

export async function clearSale(form: FormData) {
  await requireAdmin();
  const ids = form.getAll('ids').map(String).filter(Boolean);
  const to = back(form, '/admin/productos');
  if (!ids.length) redirect(withMsg(to, 'Selecciona al menos un producto.'));
  const err = await updateProducts(ids, { sale_percent: null, sale_price: null });
  redirect(withMsg(to, err ?? `Oferta quitada de ${ids.length} producto${ids.length === 1 ? '' : 's'}.`));
}

// ─── Visibility ─────────────────────────────────────────────────────────────

/** Hide products from the website / show them again (shown products still need a photo). */
export async function hideProducts(form: FormData) { return setHidden(form, true); }
export async function showProducts(form: FormData) { return setHidden(form, false); }

async function setHidden(form: FormData, hide: boolean) {
  await requireAdmin();
  const ids = form.getAll('ids').map(String).filter(Boolean);
  const to = back(form, '/admin/productos');
  if (!ids.length) redirect(withMsg(to, 'Selecciona al menos un producto.'));
  const db = ordersDb();
  let err: string | null = db ? null : 'Falta SUPABASE_SERVICE_ROLE_KEY.';
  const before = await getCatalog();
  for (let i = 0; db && !err && i < ids.length; i += 100) {
    const { error } = await db.from('products').update({ status: hide ? 'hidden' : 'draft' }).in('id', ids.slice(i, i + 100));
    if (error) err = error.message;
  }
  if (!err) await refreshProducts(ids, before);
  redirect(withMsg(to, err ?? `${ids.length} producto${ids.length === 1 ? '' : 's'} ${hide ? 'ocultado' : 'visible'}${ids.length === 1 ? '' : 's'} en la web.`));
}

/** Open the store to the public (preview off) or put it back in preview. */
export async function setPreview(form: FormData) {
  await requireAdmin();
  const preview = form.get('preview') === '1';
  const db = ordersDb();
  const { error } = db ? await db.from('store_settings').update({ catalog_preview: preview, updated_at: new Date().toISOString() }).eq('id', 1) : { error: { message: 'Falta SUPABASE_SERVICE_ROLE_KEY.' } };
  if (!error) { invalidateCatalog(); revalidatePath('/', 'layout'); }
  redirect(withMsg('/admin/productos', error?.message ?? (preview ? 'La tienda volvió a vista previa.' : 'La tienda está abierta al público. Los cambios se ven en 1–2 minutos.')));
}

/**
 * "Actualizar la tienda ahora": after new merchandise arrives (run the inventory
 * sync first), show it everywhere at once instead of at the next 2 PM / 9 PM
 * refresh. Every page is rebuilt on its next visit (Vercel ISR writes): use it
 * for deliveries, not daily.
 */
export async function refreshStore() {
  await requireAdmin();
  await touchCatalog();
  invalidateCatalog();
  revalidatePath('/', 'layout');
  redirect(withMsg('/admin/productos', 'Tienda actualizada: los cambios se ven en 1–2 minutos.'));
}

// ─── Promo codes ────────────────────────────────────────────────────────────

/** "2026-12-24" → that day's start (or end) in Panamá (UTC-5). */
const panamaDay = (d: string, end: boolean) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T${end ? '23:59:59' : '00:00:00'}-05:00` : null);
const optNum = (v: FormDataEntryValue | null) => { const n = Number(String(v ?? '').replace(',', '.')); return String(v ?? '').trim() && Number.isFinite(n) && n > 0 ? n : null; };

export async function createCode(form: FormData) {
  await requireAdmin();
  const code = String(form.get('code') ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const percent = optNum(form.get('percent'));
  const to = '/admin/codigos';
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) redirect(withMsg(to, 'El código debe tener de 3 a 30 letras o números, sin espacios.'));
  if (!percent || percent > 90) redirect(withMsg(to, 'El descuento debe estar entre 1 y 90 %.'));
  const maxUses = optNum(form.get('max_uses'));
  const row = {
    code, percent,
    max_discount: optNum(form.get('max_discount')),
    min_subtotal: optNum(form.get('min_subtotal')),
    starts_at: panamaDay(String(form.get('starts') ?? ''), false),
    expires_at: panamaDay(String(form.get('expires') ?? ''), true),
    max_uses: maxUses ? Math.floor(maxUses) : null,
    one_per_customer: form.get('one_per_customer') === 'on',
    include_sale_items: form.get('include_sale_items') === 'on',
    note: String(form.get('note') ?? '').trim().slice(0, 200) || null,
  };
  const db = ordersDb();
  const { error } = db ? await db.from('promo_codes').insert(row) : { error: { message: 'Falta SUPABASE_SERVICE_ROLE_KEY.' } };
  const msg = !error ? `Código ${code} creado.`
    : /duplicate|unique/i.test(error.message) ? `El código ${code} ya existe.`
    : /promo_codes/.test(error.message) ? 'Ejecuta supabase/migrations/0007_codes_sections.sql en Supabase.' : error.message;
  revalidatePath(to);
  redirect(withMsg(to, msg));
}

export async function setCodeActive(form: FormData) {
  await requireAdmin();
  await ordersDb()?.from('promo_codes').update({ active: form.get('active') === '1' }).eq('id', String(form.get('id') ?? ''));
  revalidatePath('/admin/codigos');
  redirect('/admin/codigos');
}

export async function deleteCode(form: FormData) {
  await requireAdmin();
  await ordersDb()?.from('promo_codes').delete().eq('id', String(form.get('id') ?? ''));
  revalidatePath('/admin/codigos');
  redirect(withMsg('/admin/codigos', 'Código eliminado. Los pedidos que lo usaron lo conservan.'));
}

// ─── Hand-edited sections ───────────────────────────────────────────────────

async function sectionChange(form: FormData, mode: 'add' | 'remove') {
  await requireAdmin();
  const section = String(form.get('section') ?? '');
  const slugs = form.getAll('slugs').map(String).filter(Boolean);
  const to = `/admin/secciones?s=${encodeURIComponent(section)}`;
  if (!section || !slugs.length) redirect(withMsg(to, 'Selecciona al menos un producto.'));
  const db = ordersDb();
  if (!db) redirect(withMsg(to, 'Falta SUPABASE_SERVICE_ROLE_KEY.'));
  let error: { message: string } | null = null;
  if (mode === 'add') {
    // Adding back something removed by hand just undoes the removal.
    await db!.from('section_overrides').delete().eq('section', section).eq('mode', 'remove').in('product_slug', slugs);
    ({ error } = await db!.from('section_overrides').upsert(slugs.map(product_slug => ({ section, product_slug, mode })), { onConflict: 'section,product_slug' }));
  } else {
    // Removing something added by hand just undoes the addition; anything else is hidden from the section.
    const { data: added } = await db!.from('section_overrides').select('product_slug').eq('section', section).eq('mode', 'add').in('product_slug', slugs);
    const wasAdded = new Set((added ?? []).map(r => r.product_slug as string));
    if (wasAdded.size) await db!.from('section_overrides').delete().eq('section', section).in('product_slug', [...wasAdded]);
    const hide = slugs.filter(s => !wasAdded.has(s));
    if (hide.length) ({ error } = await db!.from('section_overrides').upsert(hide.map(product_slug => ({ section, product_slug, mode })), { onConflict: 'section,product_slug' }));
  }
  if (!error) await refreshSection(section);
  const n = slugs.length;
  redirect(withMsg(to, error
    ? (/section_overrides/.test(error.message) ? 'Ejecuta supabase/migrations/0007_codes_sections.sql en Supabase.' : error.message)
    : `${n} producto${n === 1 ? '' : 's'} ${mode === 'add' ? 'añadido' : 'quitado'}${n === 1 ? '' : 's'}. Se verá en la web en 1–2 minutos.`));
}
export async function sectionAdd(form: FormData) { return sectionChange(form, 'add'); }
export async function sectionRemove(form: FormData) { return sectionChange(form, 'remove'); }

export async function sectionUndo(form: FormData) {
  await requireAdmin();
  const section = String(form.get('section') ?? '');
  await ordersDb()?.from('section_overrides').delete().eq('id', Number(form.get('id')));
  await refreshSection(section);
  redirect(withMsg(`/admin/secciones?s=${encodeURIComponent(section)}`, 'Cambio deshecho.'));
}

// ─── Photo grid (/admin/productos/fotos): called from the browser, no redirect ──

export interface GridResult { ok: boolean; msg: string }
export interface GridSnapshot { id: string; status: string; hiddenLabel: string | null; salePercent: number | null; salePrice: number | null }
type Patch = Record<string, string | number | null>;

/** Update products in batches. Without migration 0008 the label is dropped and the change still applies. */
async function patchProducts(ids: string[], patch: Patch): Promise<{ error: string | null; noLabels: boolean }> {
  const db = ordersDb();
  if (!db) return { error: 'Falta SUPABASE_SERVICE_ROLE_KEY.', noLabels: false };
  let p = patch;
  let noLabels = false;
  for (let i = 0; i < ids.length; i += 100) {
    let { error } = await db.from('products').update(p).in('id', ids.slice(i, i + 100));
    if (error && /hidden_(label|at)/.test(error.message) && ('hidden_label' in p || 'hidden_at' in p)) {
      const { hidden_label: _l, hidden_at: _a, ...rest } = p;
      p = rest; noLabels = true;
      ({ error } = await db.from('products').update(p).in('id', ids.slice(i, i + 100)));
    }
    if (error) return { error: /sale_/.test(error.message) ? 'Falta ejecutar la migración 0004_admin.sql en Supabase.' : error.message, noLabels };
  }
  return { error: null, noLabels };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export async function gridUpdate(
  ids: string[],
  op: 'hide' | 'show' | 'sale' | 'unsale',
  opts: { label?: string; mode?: 'percent' | 'price'; value?: number } = {},
): Promise<GridResult> {
  await requireAdmin();
  ids = [...new Set(ids.map(String).filter(Boolean))];
  if (!ids.length) return { ok: false, msg: 'Selecciona al menos un producto.' };
  let patch: Patch;
  if (op === 'hide') {
    const label = (opts.label ?? '').trim().slice(0, 60);
    patch = { status: 'hidden', hidden_label: label || null, hidden_at: new Date().toISOString() };
  } else if (op === 'show') {
    patch = { status: 'draft', hidden_label: null, hidden_at: null };
  } else if (op === 'sale') {
    const v = Number(opts.value);
    if (!Number.isFinite(v) || v <= 0 || (opts.mode !== 'price' && v >= 100)) {
      return { ok: false, msg: opts.mode === 'price' ? 'Escribe un precio de oferta válido.' : 'El descuento debe estar entre 1 y 99 %.' };
    }
    patch = opts.mode === 'price' ? { sale_price: Math.round(v * 100) / 100, sale_percent: null } : { sale_percent: Math.round(v * 100) / 100, sale_price: null };
  } else {
    patch = { sale_percent: null, sale_price: null };
  }
  const before = await getCatalog();
  const { error, noLabels } = await patchProducts(ids, patch);
  if (error) return { ok: false, msg: error };
  await refreshProducts(ids, before);
  const n = plural(ids.length, 'color', 'colores');
  const msg = op === 'hide' ? `${n} ${ids.length === 1 ? 'ocultado' : 'ocultados'} de la web${patch.hidden_label && !noLabels ? ` con la etiqueta "${patch.hidden_label}"` : ''}.`
    : op === 'show' ? `${n} ${ids.length === 1 ? 'visible' : 'visibles'} otra vez en la web (si tienen foto y stock).`
    : op === 'sale' ? `Oferta aplicada a ${n}.`
    : `Oferta quitada de ${n}.`;
  return { ok: true, msg: msg + (noLabels && op === 'hide' && patch.hidden_label ? ' (La etiqueta no se guardó: ejecuta supabase/migrations/0008_hidden_labels.sql en Supabase.)' : '') + ' Se verá en la web en 1–2 minutos.' };
}

/** Undo: put the products back exactly as they were before the last change. */
export async function gridRestore(prev: GridSnapshot[]): Promise<GridResult> {
  await requireAdmin();
  const before = await getCatalog();
  const groups = new Map<string, { patch: Patch; ids: string[] }>();
  for (const s of prev.slice(0, 5000)) {
    const patch: Patch = {
      status: s.status === 'hidden' ? 'hidden' : s.status === 'published' ? 'published' : 'draft',
      hidden_label: s.hiddenLabel ?? null,
      sale_percent: s.salePercent ?? null, sale_price: s.salePrice ?? null,
    };
    const k = JSON.stringify(patch);
    (groups.get(k) ?? groups.set(k, { patch, ids: [] }).get(k)!).ids.push(String(s.id));
  }
  for (const { patch, ids } of groups.values()) {
    const { error } = await patchProducts(ids, patch);
    if (error) return { ok: false, msg: error };
  }
  await refreshProducts(prev.slice(0, 5000).map(s => String(s.id)), before);
  return { ok: true, msg: 'Cambio deshecho.' };
}
