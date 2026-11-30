import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { STORE, storeAddress, whatsappUrl } from '@/config/store';

// Placeholder copy. Final texts for terms, returns (ACODECO) and privacy
// (Ley 81 de 2019) need review by a Panamanian lawyer before launch (plan §8).
const PAGES: Record<string, { title: string; body: string[] }> = {
  contacto: { title: 'Contacto', body: ['Escríbenos por WhatsApp o visítanos en tienda.', storeAddress() + (STORE.store.hours ? ` Horario: ${STORE.store.hours}.` : '')] },
  envios: { title: 'Envíos', body: [
    `Entregas a domicilio solo dentro de ${STORE.shippingArea}${STORE.shippingFee != null ? `: $${STORE.shippingFee}` : ''}${STORE.freeShippingFrom ? `, gratis en compras desde $${STORE.freeShippingFrom}` : ''}.`,
    'Retiro en tienda sin costo. Para cualquier consulta sobre tu entrega, escríbenos por WhatsApp.',
  ] },
  'cambios-y-devoluciones': { title: 'Cambios y devoluciones', body: ['Cambio de talla gratis en tienda o a domicilio.', '[Política completa de cambios y devoluciones según las normas de ACODECO: por confirmar.]'] },
  terminos: { title: 'Términos y condiciones', body: ['[Términos de venta: por redactar y revisar con un abogado.]'] },
  privacidad: { title: 'Privacidad', body: ['[Política de privacidad conforme a la Ley 81 de 2019 de protección de datos personales: por redactar y revisar con un abogado.]'] },
};

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() { return Object.keys(PAGES).map(slug => ({ slug })); }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: PAGES[(await params).slug]?.title ?? 'Ayuda' };
}

export default async function HelpPage({ params }: Props) {
  const page = PAGES[(await params).slug];
  if (!page) notFound();
  return (
    <section className="gutter flex max-w-[760px] flex-col gap-5 pb-24 pt-10">
      <h1 className="display m-0 text-[clamp(36px,5vw,64px)] leading-none">{page.title}</h1>
      {page.body.map((p, i) => <p key={i} className="m-0 text-[15px] leading-relaxed">{p}</p>)}
      <div><a className="btn btn-outline" href={whatsappUrl('Hola, tengo una consulta.')} target="_blank" rel="noopener">Escríbenos por WhatsApp</a></div>
    </section>
  );
}
