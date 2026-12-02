import type { Metadata } from 'next';
import { JsonLd, siteUrl, storeJsonLd } from '@/components/JsonLd';
import { StorePhoto } from '@/components/StorePhoto';
import { STORE, storeAddress, whatsappUrl } from '@/config/store';

export const metadata: Metadata = {
  title: `Tienda ${STORE.brand} en ${STORE.store.name}`,
  description: `Visítanos en ${STORE.store.name}, ${STORE.store.unit}, ${STORE.store.city}. ${STORE.store.hours}.`,
  alternates: { canonical: '/tienda' },
};

export default function StorePage() {
  return (
    <section className="grid bg-off md:grid-cols-2">
      <JsonLd data={storeJsonLd(siteUrl())} />
      <StorePhoto className="aspect-[4/5] md:aspect-auto md:min-h-[640px]" />
      <div className="flex flex-col justify-center gap-5 px-6 py-16 md:px-12">
        <span className="eyebrow">Tienda</span>
        <h1 className="display m-0 text-[clamp(32px,4vw,48px)] leading-[1.05]">{STORE.brand} Panamá</h1>
        <p className="m-0 max-w-[440px] text-[15px] leading-relaxed">{storeAddress()}</p>
        {STORE.store.hours && <p className="m-0 max-w-[440px] text-[15px] leading-relaxed">Horario: {STORE.store.hours}</p>}
        <p className="m-0 max-w-[440px] text-[15px] leading-relaxed text-muted">Compra en línea y retira en tienda, o reserva una cita con un estilista.</p>
        <div className="flex flex-wrap gap-3">
          {STORE.store.mapsUrl && <a className="btn btn-dark" href={STORE.store.mapsUrl} target="_blank" rel="noopener">Cómo llegar</a>}
          <a className="btn btn-outline" href={whatsappUrl('Hola, quiero reservar una cita en la tienda.')} target="_blank" rel="noopener">Reservar cita</a>
        </div>
      </div>
    </section>
  );
}
