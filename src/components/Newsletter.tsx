'use client';

import { useActionState } from 'react';
import { subscribe, type SignupState } from '@/app/actions';
import { STORE } from '@/config/store';

export function Newsletter() {
  const [state, action, pending] = useActionState<SignupState, FormData>(subscribe, null);
  return (
    <section className="flex flex-col items-center gap-5 border-b border-line px-6 py-20 text-center">
      <h2 className="m-0 text-2xl font-normal uppercase tracking-[0.04em]">Únete a {STORE.brand}</h2>
      <p className="m-0 max-w-[460px] text-sm leading-relaxed text-muted">Novedades, lanzamientos y eventos en tienda.</p>
      <form action={action} className="flex w-full max-w-[460px] border-b border-ink">
        <label htmlFor="nl-email" className="sr-only">Correo electrónico</label>
        <input id="nl-email" name="email" type="email" required placeholder="Correo electrónico" autoComplete="email"
          className="min-w-0 flex-1 border-0 bg-transparent py-3.5 text-sm outline-none" />
        <button type="submit" disabled={pending} className="label min-h-11 border-0 bg-transparent disabled:opacity-50">
          {pending ? 'Enviando…' : 'Suscribirme'}
        </button>
      </form>
      <p aria-live="polite" className={`m-0 min-h-5 text-[13px] ${state?.ok ? 'text-ink' : 'text-muted'}`}>{state?.message}</p>
    </section>
  );
}
