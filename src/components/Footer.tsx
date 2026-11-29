import Link from 'next/link';
import { STORE, whatsappUrl } from '@/config/store';

const col = 'flex flex-col';
const head = 'eyebrow !text-ink mb-3';
const lnk = 'text-[13px] leading-[2.1]';

export function Footer() {
  const social = [
    ['Instagram', STORE.social.instagram], ['TikTok', STORE.social.tiktok], ['Facebook', STORE.social.facebook],
  ].filter(([, u]) => u) as Array<[string, string]>;
  return (
    <footer className="gutter flex flex-col gap-12 pb-8 pt-14">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-8">
        <div className={col}>
          <span className={head}>Descubre</span>
          <Link className={lnk} href="/coleccion/nuevos">Nuevos ingresos</Link>
          <Link className={lnk} href="/coleccion/ropa">Ropa</Link>
          <Link className={lnk} href="/coleccion/accesorios">Accesorios</Link>
          <Link className={lnk} href="/coleccion/zapatos">Zapatos</Link>
        </div>
        <div className={col}>
          <span className={head}>Tienda</span>
          <Link className={lnk} href="/tienda">Nuestra tienda</Link>
          <Link className={lnk} href="/guia-de-tallas">Guía de tallas</Link>
          <Link className={lnk} href="/favoritos">Favoritos</Link>
        </div>
        <div className={col}>
          <span className={head}>Ayuda</span>
          <Link className={lnk} href="/ayuda/contacto">Contacto</Link>
          <Link className={lnk} href="/ayuda/envios">Envíos</Link>
          <Link className={lnk} href="/ayuda/cambios-y-devoluciones">Cambios y devoluciones</Link>
          <Link className={lnk} href="/ayuda/terminos">Términos y condiciones</Link>
          <Link className={lnk} href="/ayuda/privacidad">Privacidad</Link>
        </div>
        <div className={col}>
          <span className={head}>Síguenos</span>
          {social.map(([n, u]) => <a key={n} className={lnk} href={u} target="_blank" rel="noopener">{n}</a>)}
          <a className={lnk} href={whatsappUrl('Hola, tengo una consulta.')} target="_blank" rel="noopener">WhatsApp</a>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-5 border-t border-line pt-6">
        <span className="text-base font-medium uppercase tracking-[var(--tracking-logo)]">{STORE.brand}</span>
        <div className="flex flex-wrap gap-1.5">
          {STORE.payments.map(p => (
            <span key={p} className="inline-flex h-[26px] w-10 items-center justify-center border border-line text-[8px] text-muted">{p}</span>
          ))}
        </div>
        <span className="text-xs text-muted">© {new Date().getFullYear()} {STORE.legalName} · Distribuidor oficial {STORE.brand} en Panamá · Panamá / Español</span>
      </div>
    </footer>
  );
}
