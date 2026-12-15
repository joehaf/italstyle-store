import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BOGO_PROMO, BUNDLE_PROMOS, bogoOn } from '@/config/promos';
import { STORE, deliveryPriceText, storeAddress, whatsappUrl } from '@/config/store';
import { deliveryAreasText } from '@/config/barrios';

// Basic texts written for launch. Review with a Panamanian lawyer when possible
// (consumer protection: Ley 45 de 2007 / ACODECO; data protection: Ley 81 de 2019).
// A line starting with "## " is a heading.

const phone = STORE.whatsapp ? `+${STORE.whatsapp.slice(0, 3)} ${STORE.whatsapp.slice(3, 7)}-${STORE.whatsapp.slice(7)}` : '';
const contactLine = `WhatsApp ${phone} o en nuestra tienda: ${storeAddress()}`;
const brand = STORE.legalName || `${STORE.brand} Panamá`;
const tax = `${Math.round(STORE.itbms * 100)}%`;
const delivery = deliveryPriceText();

const PAGES: Record<string, { title: string; body: string[] }> = {
  contacto: { title: 'Contacto', body: [
    `Escríbenos por WhatsApp al ${phone} o visítanos en tienda.`,
    storeAddress() + (STORE.store.hours ? ` Horario: ${STORE.store.hours}.` : ''),
  ] },

  envios: { title: 'Envíos', body: [
    `Entregas a domicilio solo dentro de ${STORE.shippingArea}: ${delivery}.`,
    `Zonas de entrega: ${deliveryAreasText()}. ¿Tu zona no está en la lista? Escríbenos por WhatsApp.`,
    'Retiro en tienda sin costo. Después de tu compra te escribimos por WhatsApp para coordinar la entrega o el retiro.',
  ] },

  'cambios-y-devoluciones': { title: 'Cambios y devoluciones', body: [
    '## Cambio de talla gratis',
    `Puedes cambiar tu compra por otra talla o color dentro de los ${STORE.exchangeDays} días calendario siguientes a la compra o entrega, en nuestra tienda de ${STORE.store.name} o a domicilio dentro de ${STORE.shippingArea}, sin costo.`,
    '## Condiciones',
    'La prenda debe estar sin usar, sin lavar, con sus etiquetas originales, y presentar el número de pedido (DJ-…) o la factura.',
    'Si cambias por un artículo de mayor precio, pagas la diferencia; si es de menor precio, te entregamos la diferencia como crédito en tienda.',
    'Por higiene no se aceptan cambios de ropa interior, medias ni trajes de baño, salvo defecto de fábrica. Las prendas con arreglos de sastrería (ruedo, ajustes) no se pueden cambiar.',
    '## Productos defectuosos',
    'Si tu artículo tiene un defecto de fábrica, escríbenos con fotos dentro de los 30 días siguientes a la compra. Te lo cambiamos por el mismo artículo o, si no hay disponibilidad, te reembolsamos el monto pagado, conforme a la Ley 45 de 2007 de protección al consumidor.',
    '## Reembolsos',
    'Si un artículo que pagaste en línea no está disponible, te ofrecemos otra talla o color o te reembolsamos el total a la misma tarjeta. Los reembolsos con tarjeta pueden tardar de 5 a 15 días hábiles en reflejarse, según tu banco.',
    '## Cómo solicitarlo',
    `Escríbenos por WhatsApp (${phone}) con tu número de pedido, o visítanos en tienda.`,
  ] },

  terminos: { title: 'Términos y condiciones', body: [
    `Estos términos aplican a las compras en este sitio web de ${brand}. Al hacer un pedido aceptas estas condiciones.`,
    '## Quiénes somos',
    `${brand} es la tienda de ${STORE.brand} en Panamá. Contacto: ${contactLine}`,
    '## Precios e impuestos',
    `Los precios están en dólares estadounidenses (USD) y no incluyen el ITBMS (${tax}), que se suma en el carrito y en el pago. Los precios y promociones pueden cambiar sin previo aviso; se aplica el precio vigente al momento de tu compra.`,
    '## Disponibilidad',
    'Nuestro inventario se comparte con la tienda física y se actualiza periódicamente. Si un artículo que pagaste ya no está disponible, te contactamos para ofrecerte otra talla o color o el reembolso total.',
    '## Pago',
    'Aceptamos tarjetas de crédito y débito Visa y Mastercard a través de PagueloFácil, una pasarela de pago segura. Nosotros no vemos ni guardamos los datos de tu tarjeta. También puedes hacer tu pedido por WhatsApp.',
    '## Confirmación del pedido',
    'Tu pedido queda confirmado cuando el pago es aprobado. Verás tu número de pedido (DJ-…) y te escribiremos por WhatsApp para coordinar la entrega o el retiro.',
    '## Entrega',
    `Retiro en tienda sin costo en ${storeAddress()} Envío a domicilio solo dentro de ${STORE.shippingArea}: ${delivery}.`,
    '## Promociones',
    'Las promociones aplican mientras haya existencias y según sus condiciones, y no se combinan entre sí en el mismo artículo.',
    ...BUNDLE_PROMOS.filter(P => P.active).map(P => `"${P.banner}": cada grupo de ${P.qty} ${P.unit[1]}${P.styles ? ` (Ref. ${P.styles.join(', ')}, cualquier color)` : ''} del carrito cuesta $${P.price.toFixed(2)} más ITBMS; si ${P.unit[2]} ${P.unit[1]} tienen precios distintos, se agrupan ${P.unit[2]} de mayor precio primero.`),
    ...(bogoOn() ? [`"${BOGO_PROMO.banner}": por cada 2 artículos a precio regular, el de menor precio tiene ${BOGO_PROMO.percent}% de descuento; los artículos se emparejan del de mayor al de menor precio. No aplica a artículos en oferta ni a los incluidos en otra promoción.`] : []),
    '## Cambios y devoluciones',
    'Consulta nuestra política de cambios y devoluciones en la sección de Ayuda.',
    '## Propiedad intelectual',
    `La marca ${STORE.brand}, las fotografías y los textos de este sitio pertenecen a sus titulares y no pueden usarse sin autorización.`,
    '## Ley aplicable',
    'Estos términos se rigen por las leyes de la República de Panamá, incluida la Ley 45 de 2007 de protección al consumidor. Si tienes un reclamo, escríbenos primero para resolverlo; también puedes acudir a la ACODECO.',
  ] },

  privacidad: { title: 'Política de privacidad', body: [
    `En ${brand} cuidamos tus datos personales conforme a la Ley 81 de 2019 de protección de datos personales de Panamá.`,
    '## Qué datos recogemos',
    'Cuando compras: nombre, correo electrónico, teléfono, dirección de entrega (si eliges envío), notas del pedido y el detalle de tu compra. Si te suscribes al boletín: tu correo electrónico. No recibimos ni guardamos los datos de tu tarjeta: los procesa PagueloFácil.',
    '## Para qué los usamos',
    'Para procesar, cobrar y entregar tu pedido, contactarte sobre él (por WhatsApp, teléfono o correo), atender cambios y reclamos, y cumplir obligaciones legales y fiscales. Tu correo del boletín solo se usa para enviarte novedades, y puedes darte de baja cuando quieras.',
    '## Con quién los compartimos',
    'Solo con quienes nos ayudan a prestar el servicio: PagueloFácil (pagos) y los proveedores que alojan el sitio web y la base de datos, que pueden estar fuera de Panamá y protegen la información. No vendemos ni alquilamos tus datos.',
    '## Cuánto tiempo los guardamos',
    'Los datos de tus pedidos, el tiempo necesario para atenderlos y el que exige la ley; los del boletín, hasta que te des de baja.',
    '## Tus derechos',
    `Puedes pedir acceso, rectificación, cancelación u oposición al uso de tus datos, y su portabilidad. Escríbenos por WhatsApp (${phone}) o visítanos en tienda; te respondemos en el plazo que establece la ley.`,
    '## Tu navegador',
    'El carrito y tus favoritos se guardan solo en tu navegador.',
    'Usamos Google Tag Manager, Google Analytics y Google Ads, que colocan cookies para medir las visitas y el resultado de nuestros anuncios (por ejemplo, si una visita desde un anuncio terminó en compra). No vendemos tus datos. Puedes bloquear o borrar estas cookies desde tu navegador.',
    'También medimos las visitas con dos cookies propias (dj_vid y dj_sid) que guardan solo un número al azar: así sabemos, sin saber quién eres, qué páginas se ven, cuánto tiempo, de dónde llega la visita (por ejemplo Instagram o Google), el tipo de dispositivo, la ciudad aproximada según la conexión (nunca tu ubicación exacta) y si se añadió algo al carrito o se completó una compra. Estos datos no incluyen tu nombre, correo, teléfono ni dirección, y se borran después de unos 13 meses.',
    'Si eliges «No medir mis visitas» en el aviso de cookies, dejamos de medir tus visitas y Google no usa cookies de análisis ni de anuncios en tu navegador. Para cambiar tu elección, borra los datos de este sitio en tu navegador.',
    '## Cambios',
    'Podemos actualizar esta política; la versión vigente siempre estará en esta página.',
  ] },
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
    <section className="gutter flex max-w-[760px] flex-col gap-4 pb-24 pt-10">
      <h1 className="display m-0 mb-2 text-[clamp(36px,5vw,64px)] leading-none">{page.title}</h1>
      {page.body.map((p, i) => p.startsWith('## ')
        ? <h2 key={i} className="label m-0 mt-4">{p.slice(3)}</h2>
        : <p key={i} className="m-0 text-[15px] leading-relaxed">{p}</p>)}
      <div className="mt-4"><a className="btn btn-outline" href={whatsappUrl('Hola, tengo una consulta.')} target="_blank" rel="noopener">Escríbenos por WhatsApp</a></div>
    </section>
  );
}
