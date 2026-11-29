import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="flex flex-col items-center gap-6 px-6 py-32 text-center">
      <h1 className="display m-0 text-[clamp(36px,5vw,64px)] leading-none">Página no encontrada</h1>
      <p className="m-0 text-sm text-muted">Puede que el producto ya no esté disponible.</p>
      <Link className="btn btn-dark" href="/coleccion/nuevos">Ver nuevos ingresos</Link>
    </section>
  );
}
