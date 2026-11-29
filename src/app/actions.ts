'use server';

import { createClient } from '@supabase/supabase-js';

export type SignupState = { ok: boolean; message: string } | null;

/** Footer newsletter: inserts into newsletter_signups with the public key (insert-only RLS). */
export async function subscribe(_prev: SignupState, form: FormData): Promise<SignupState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return { ok: false, message: 'Escribe un correo válido.' };
  }
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { ok: false, message: 'Suscripción no disponible por ahora.' };
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await db.from('newsletter_signups').insert({ email });
  if (error && error.code !== '23505') {   // 23505 = already subscribed: fine
    console.error('[newsletter]', error.message);
    return { ok: false, message: 'No pudimos guardar tu correo. Inténtalo de nuevo.' };
  }
  return { ok: true, message: '¡Gracias! Te escribiremos con las novedades.' };
}
