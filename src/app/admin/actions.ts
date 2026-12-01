'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { checkPassword, endSession, requireAdmin, startSession } from '@/lib/admin/auth';
import { invalidateCatalog } from '@/lib/catalog';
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

// ─── Sales ──────────────────────────────────────────────────────────────────

async function updateProducts(ids: string[], patch: Record<string, number | null>): Promise<string | null> {
  const db = ordersDb();
  if (!db) return 'Falta SUPABASE_SERVICE_ROLE_KEY.';
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await db.from('products').update(patch).in('id', ids.slice(i, i + 100));
    if (error) return /sale_/.test(error.message) ? 'Falta ejecutar la migración 0004_admin.sql en Supabase.' : error.message;
  }
  invalidateCatalog();
  revalidatePath('/', 'layout');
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
  for (let i = 0; db && !err && i < ids.length; i += 100) {
    const { error } = await db.from('products').update({ status: hide ? 'hidden' : 'draft' }).in('id', ids.slice(i, i + 100));
    if (error) err = error.message;
  }
  if (!err) { invalidateCatalog(); revalidatePath('/', 'layout'); }
  redirect(withMsg(to, err ?? `${ids.length} producto${ids.length === 1 ? '' : 's'} ${hide ? 'ocultado' : 'visible'}${ids.length === 1 ? '' : 's'} en la web.`));
}

/** Open the store to the public (preview off) or put it back in preview. */
export async function setPreview(form: FormData) {
  await requireAdmin();
  const preview = form.get('preview') === '1';
  const db = ordersDb();
  const { error } = db ? await db.from('store_settings').update({ catalog_preview: preview }).eq('id', 1) : { error: { message: 'Falta SUPABASE_SERVICE_ROLE_KEY.' } };
  if (!error) { invalidateCatalog(); revalidatePath('/', 'layout'); }
  redirect(withMsg('/admin/productos', error?.message ?? (preview ? 'La tienda volvió a vista previa.' : 'La tienda está abierta al público. Los cambios se ven en 1–2 minutos.')));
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
  if (!error) { invalidateCatalog(); revalidatePath('/', 'layout'); }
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
  invalidateCatalog(); revalidatePath('/', 'layout');
  redirect(withMsg(`/admin/secciones?s=${encodeURIComponent(section)}`, 'Cambio deshecho.'));
}
