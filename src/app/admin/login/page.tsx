import { redirect } from 'next/navigation';
import { adminConfigured, isAdmin } from '@/lib/admin/auth';
import { login } from '../actions';

type Props = { searchParams: Promise<{ error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  if (await isAdmin()) redirect('/admin/pedidos');
  const { error } = await searchParams;
  return (
    <section className="gutter mx-auto flex max-w-[420px] flex-col gap-6 py-20">
      <h1 className="display m-0 text-4xl leading-none">Administración</h1>
      {!adminConfigured() ? (
        <p className="m-0 text-sm leading-relaxed">
          Falta configurar la contraseña: en Vercel agrega la variable <code>ADMIN_PASSWORD</code> (mínimo 8 caracteres) y vuelve a desplegar.
        </p>
      ) : (
        <form action={login} className="flex flex-col gap-5">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Contraseña</span>
            <input name="password" type="password" required autoFocus autoComplete="current-password" className="input-line w-full bg-transparent" />
          </label>
          {error && <p className="m-0 text-[13px] font-semibold text-sale" role="alert">Contraseña incorrecta.</p>}
          <button className="btn btn-dark">Entrar</button>
        </form>
      )}
    </section>
  );
}
