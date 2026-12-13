/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd, siteUrl, storeJsonLd } from '@/components/JsonLd';
import { sized } from '@/lib/img';
import { Carousel } from '@/components/Carousel';
import { HeroVideo } from '@/components/HeroVideo';
import { Newsletter } from '@/components/Newsletter';
import { StorePhoto } from '@/components/StorePhoto';
import { SetupNotice } from '@/components/SetupNotice';
import { ProductCard } from '@/components/ProductCard';
import { HOME_IMAGES, tileImage } from '@/config/home';
import { STORE, freeShippingText, storeAddress, whatsappUrl } from '@/config/store';
import { activeCollections, getCatalog, homeSelections, setupStatus, toCard } from '@/lib/catalog';

// ISR: rebuilt at most once a day (Vercel ISR writes). Stock changes only with the 3-day sync; admin saves refresh at once; checkout re-checks live stock.
export const revalidate = 86400;
export const metadata: Metadata = { alternates: { canonical: '/' } };

const TILE_ORDER = ['trajes', 'blazers', 'camisas', 'knitwear', 'pantalones', 'zapatos', 'polos', 't-shirts', 'outerwear'];

export default async function Home() {
  const catalog = await getCatalog();
  const { essentials, fresh } = homeSelections(catalog);
  const active = activeCollections(catalog);
  const tiles = TILE_ORDER.map(s => active.find(c => c.slug === s)).filter(Boolean).slice(0, 6) as typeof active;
  const ship = freeShippingText();

  // [title, subtitle, link?]
  const services: Array<[string, string, string?]> = [
    ship ? ['Envío gratis', STORE.freeShippingFrom ? `${STORE.shippingArea}, desde $${STORE.freeShippingFrom}` : `En todos los pedidos · ${STORE.shippingArea}`, '/ayuda/envios'] : ['Envíos a domicilio', STORE.shippingArea, '/ayuda/envios'],
    ['Cambio de talla gratis', 'En tienda o a domicilio', '/ayuda/cambios-y-devoluciones'],
    ['Pedidos por WhatsApp', 'Te asesoramos con la talla', whatsappUrl('Hola, quiero ayuda con una talla.')],
    ['Asesoría en tienda', 'Reserva una cita con un estilista', whatsappUrl('Hola, quiero reservar una cita de asesoría en la tienda de Multiplaza.')],
  ];

  return (
    <>
      <span data-home hidden />
      <JsonLd data={storeJsonLd(siteUrl())} />
      {/* HERO: sits under the transparent header */}
      <section className="relative -mt-[72px] flex h-[640px] flex-col bg-hero text-white md:-mt-20 md:h-[820px]">
        <HeroVideo />
        <div className="relative z-[1] mt-auto flex flex-wrap items-end justify-between gap-8 px-4 pb-14 md:px-10">
          <div className="flex max-w-[900px] flex-col gap-5">
            <span className="text-xs font-semibold uppercase tracking-[0.2em]">{STORE.season}</span>
            <h1 className="display m-0 text-[clamp(48px,7vw,104px)]">Nuevos ingresos</h1>
            <div><Link className="btn btn-outline-light" href="/coleccion/nuevos">Descubrir</Link></div>
          </div>
        </div>
      </section>

      <SetupNotice message={setupStatus(catalog)} />

      {essentials.length > 0 && (
        <section data-ga-list-id="inicio-imprescindibles" data-ga-list-name="Inicio · Los imprescindibles" className="pb-16 pt-14">
          <Carousel header={
            <div className="flex flex-col gap-1.5">
              <span className="eyebrow">Selección</span>
              <h2 className="h-section">Los imprescindibles</h2>
            </div>
          }>
            {[...essentials.map(p => <ProductCard key={p.slug} p={toCard(p)} />), <SeeAll key="all" href="/coleccion/todo" />]}
          </Carousel>
        </section>
      )}

      {/* SERVICE STRIP */}
      <section className="grid grid-cols-2 bg-black text-white lg:grid-cols-4">
        {services.map(([t, s, href], i) => {
          const cls = `flex flex-col items-center gap-1.5 px-6 py-7 text-center ${i % 2 === 0 ? 'border-r border-[#353433]' : ''} ${i === 1 ? 'lg:border-r lg:border-[#353433]' : ''} ${href ? 'transition-colors hover:bg-[#1a1a1a]' : ''}`;
          const inner = <><span className="text-[11px] font-semibold uppercase tracking-[var(--tracking-label)]">{t}</span><span className="text-xs text-[#BDBDBD]">{s}</span></>;
          if (!href) return <div key={t} className={cls}>{inner}</div>;
          return href.startsWith('/')
            ? <Link key={t} href={href} className={cls}>{inner}</Link>
            : <a key={t} href={href} target="_blank" rel="noopener" className={cls}>{inner}</a>;
        })}
      </section>

      {/* EDITORIAL 2-UP */}
      <section className="grid gap-2 p-2 md:grid-cols-2">
        <Editorial href="/coleccion/blazers" bg="#3A3936" image={HOME_IMAGES.editorialBlazers} eyebrow="Nuevas proporciones" title="Blazers" cta="Descubre el fit" />
        <Editorial href="/coleccion/pantalones" bg="#4A4A47" image={HOME_IMAGES.editorialOffice} eyebrow="Sastrería para la ciudad" title="Back to office" cta="Ver la colección" />
      </section>

      {tiles.length > 0 && (
        <section className="gutter flex flex-col gap-7 py-[72px]">
          <h2 className="h-section text-center">Compra por categoría</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {tiles.map(c => (
              <Link key={c.slug} href={`/coleccion/${c.slug}`} className="flex flex-col gap-3">
                <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden bg-photo">
                  {tileImage(c.slug)
                    ? <img src={sized(tileImage(c.slug), 600)!} alt={c.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
                    : <span className="ph">Foto 4:5</span>}
                </div>
                <span className="text-center text-xs font-semibold uppercase tracking-[0.16em]">{c.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* CEREMONIA: photo + dark panel (studio photos are light, so the text sits beside it, not on it) */}
      <section className="grid bg-[#1E1E1D] text-white md:grid-cols-2">
        <Link href="/coleccion/ceremonia" className="relative block aspect-[4/5] overflow-hidden bg-photo md:aspect-auto md:min-h-[620px]" tabIndex={-1} aria-hidden="true">
          <img src={HOME_IMAGES.ceremonia} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-[center_20%] transition-transform duration-500 hover:scale-[1.03]" />
        </Link>
        <div className="flex flex-col items-center justify-center gap-5 px-6 py-16 text-center md:px-12">
          <span className="text-xs font-semibold uppercase tracking-[0.2em]">Concept</span>
          <h2 className="display m-0 text-[clamp(36px,5vw,64px)] leading-[1.05]">Ceremonia</h2>
          <p className="m-0 max-w-[420px] text-[15px] leading-relaxed text-[#E4E4E4]">Esmóquines, camisa, corbatines y tirantes para bodas y eventos de gala.</p>
          <Link className="btn btn-outline-light" href="/coleccion/ceremonia">Descubrir</Link>
        </div>
      </section>

      {fresh.length > 0 && (
        <section data-ga-list-id="inicio-nuevos" data-ga-list-name="Inicio · Nuevos ingresos" className="py-16">
          <Carousel header={<h2 className="h-section">Nuevos ingresos</h2>}>
            {[...fresh.map(p => <ProductCard key={p.slug} p={toCard(p)} badge={p.isNew ? 'Nuevo' : null} />), <SeeAll key="all" href="/coleccion/nuevos" />]}
          </Carousel>
        </section>
      )}

      {/* STORE LOCATOR */}
      <section className="grid bg-off md:grid-cols-2">
        <StorePhoto className="aspect-[4/5] md:aspect-auto md:min-h-[560px]" />
        <div className="flex flex-col justify-center gap-5 px-6 py-16 md:px-12">
          <span className="eyebrow">Nuestra tienda</span>
          <h2 className="display m-0 text-[clamp(32px,4vw,48px)] leading-[1.05]">Visítanos</h2>
          <p className="m-0 max-w-[440px] text-[15px] leading-relaxed">
            {storeAddress()}{STORE.store.hours && <> Horario: {STORE.store.hours}.</>}
          </p>
          <div className="flex flex-wrap gap-3">
            {STORE.store.mapsUrl && <a className="btn btn-dark" href={STORE.store.mapsUrl} target="_blank" rel="noopener">Cómo llegar</a>}
            <Link className="btn btn-outline" href="/tienda">Ver tienda</Link>
          </div>
        </div>
      </section>

      <Newsletter />
    </>
  );
}

function SeeAll({ href }: { href: string }) {
  return (
    <Link href={href} className="flex aspect-[3/4] items-center justify-center border border-line">
      <span className="link-u">Ver todo</span>
    </Link>
  );
}

function Editorial({ href, bg, image, eyebrow, title, cta }: { href: string; bg: string; image?: string; eyebrow: string; title: string; cta: string }) {
  return (
    <Link href={href} className="group relative flex h-[560px] flex-col justify-end overflow-hidden p-8 text-white md:h-[760px] md:p-10" style={{ background: bg }}>
      {image
        ? <img src={image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]" />
        : <span className="ph-dark absolute inset-x-0 top-1/2 text-center">Foto editorial vertical 4:5</span>}
      {/* light studio photos: darken the bottom so the white text reads */}
      {image && <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />}
      <span className="relative text-xs font-semibold uppercase tracking-[0.2em]">{eyebrow}</span>
      <span className="display relative mt-3 text-[clamp(40px,5vw,72px)] leading-none">{title}</span>
      <span className="link-u relative mt-6 self-start">{cta}</span>
    </Link>
  );
}
