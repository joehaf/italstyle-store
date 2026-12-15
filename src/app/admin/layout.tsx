import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { isAdmin } from '@/lib/admin/auth';
import { logout } from './actions';

export const metadata: Metadata = { title: 'Administración', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await isAdmin();
  return (
    <div className="min-h-[70vh] bg-off">
      {admin && (
        <nav className="gutter flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-white py-3 text-xs font-semibold uppercase tracking-[0.14em] md:px-10">
          <span className="text-muted">Admin</span>
          <Link href="/admin/pedidos">Pedidos</Link>
          <Link href="/admin/analitica">Analítica</Link>
          <Link href="/admin/productos/fotos">Productos y ofertas</Link>
          <Link href="/admin/secciones">Secciones</Link>
          <Link href="/admin/codigos">Códigos</Link>
          <form action={logout} className="ml-auto"><button className="text-muted underline underline-offset-2">Salir</button></form>
        </nav>
      )}
      {children}
    </div>
  );
}
