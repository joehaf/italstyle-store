/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { Carousel } from '@/components/Carousel';
import { HeroVideo } from '@/components/HeroVideo';
import { Newsletter } from '@/components/Newsletter';
import { SetupNotice } from '@/components/SetupNotice';
import { ProductCard } from '@/components/ProductCard';
import { HOME_IMAGES, tileImage } from '@/config/home';
import { STORE, freeShippingText, storeAddress } from '@/config/store';
import { activeCollections, getCatalog, homeSelections, setupStatus, toCard } from '@/lib/catalog';

export const revalidate = 300;

const TILE_ORDER = ['trajes', 'blazers', 'camisas', 'knitwear', 'pantalones', 'zapatos', 'polos', 't-shirts', 'outerwear'];

export default async function Home() {
  const catalog = await getCatalog();
  const { essentials, fresh } = homeSelections(catalog);
  const active = activeCollections(catalog);
  const tiles = TILE_ORDER.map(s => active.find(c => c.slug === s)).filter(Boolean).slice(0, 6) as typeof active;
  const ship = freeShippingText();

  const services: Array<[string, string]> = [
    ship ? ['Envío gratis', ship.replace('Envío gratis desde', 'En compras desde')] : ['Envíos en Panamá', 'Ciudad de Panamá y el interior'],
    ['Cambio de talla gratis', 'En tienda o a domicilio'],
    ['Pedidos por WhatsApp', 'Te asesoramos con la talla'],
    ['Asesoría en tienda', 'Reserva una cita con un estilista'],
  ];

  return (
    <>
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
        <section className="pb-16 pt-14">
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
        {services.map(([t, s], i) => (
          <div key={t} className={`flex flex-col items-center gap-1.5 px-6 py-7 text-center ${i % 2 === 0 ? 'border-r border-[#353433]' : ''} ${i === 1 ? 'lg:border-r lg:border-[#353433]' : ''}`}>
            <span className="text-[11px] font-semibold uppercase tracking-[var(--tracking-label)]">{t}</span>
            <span className="text-xs text-[#BDBDBD]">{s}</span>
          </div>
        ))}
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
                    ? <img src={tileImage(c.slug)!} alt={c.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
                    : <span className="ph">Foto 4:5</span>}
                </div>
                <span className="text-center text-xs font-semibold uppercase tracking-[0.16em]">{c.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* FULL-WIDTH BANNER */}
      <section className="relative flex h-[520px] items-center justify-center bg-[#2B2B29] px-6 text-center text-white md:h-[620px]">
        <span className="ph-dark absolute inset-x-0 bottom-6">Foto campaña horizontal 21:9</span>
        <div className="flex max-w-[760px] flex-col items-center gap-5">
          <span className="text-xs font-semibold uppercase tracking-[0.2em]">Concept</span>
          <h2 className="display m-0 text-[clamp(36px,5vw,64px)] leading-[1.05]">Ceremonia</h2>
          <p className="m-0 text-[15px] leading-relaxed text-[#E4E4E4]">Trajes y accesorios para bodas y eventos.</p>
          <Link className="btn btn-outline-light" href="/coleccion/trajes">Descubrir</Link>
        </div>
      </section>

      {fresh.length > 0 && (
        <section className="py-16">
          <Carousel header={<h2 className="h-section">Nuevos ingresos</h2>}>
            {[...fresh.map(p => <ProductCard key={p.slug} p={toCard(p)} badge={p.isNew ? 'Nuevo' : null} />), <SeeAll key="all" href="/coleccion/nuevos" />]}
          </Carousel>
        </section>
      )}

      {/* STORE LOCATOR */}
      <section className="grid bg-off md:grid-cols-2">
        <div className="flex min-h-[360px] items-center justify-center bg-[#D9D7D3] md:min-h-[520px]"><span className="ph">Foto interior de tienda</span></div>
        <div className="flex flex-col justify-center gap-5 px-6 py-16 md:px-12">
          <span className="eyebrow">Tiendas</span>
          <h2 className="display m-0 text-[clamp(32px,4vw,48px)] leading-[1.05]">Encuentra tu tienda</h2>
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
