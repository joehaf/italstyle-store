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
