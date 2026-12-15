import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Analytics, GoogleTagManager, GoogleTagManagerNoScript } from '@/components/Analytics';
import { AnnouncementBar } from '@/components/AnnouncementBar';
import { CartDrawer } from '@/components/CartDrawer';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { MenuDrawer, type MenuGroup } from '@/components/MenuDrawer';
import { PromoPopup } from '@/components/PromoPopup';
import { CookieNotice, InsightsTracker } from '@/components/Insights';
import { Providers } from '@/components/providers';
import { WELCOME_POPUP, collectionPromo } from '@/config/promos';
import { HOME_SEO } from '@/config/seo';
import { STORE } from '@/config/store';
import { activeCollections, collectionView, getCatalog } from '@/lib/catalog';
import { cardPaymentsReady } from '@/lib/orders';
import { COLLECTIONS, GROUPS } from '@/lib/naming';

// ISR: rebuilt at most once a day (Vercel ISR writes). Stock changes only with the 3-day sync; admin saves refresh at once; checkout re-checks live stock.
export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  const catalog = await getCatalog();
  const site = process.env.SITE_URL?.replace(/\/$/, '')
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
  return {
    metadataBase: new URL(site),
    title: { default: HOME_SEO.title, template: `%s · ${STORE.brand} Panamá` },
    openGraph: { siteName: `${STORE.brand} Panamá`, locale: 'es_PA', type: 'website' },
    description: HOME_SEO.description,
    // While the catalog is in preview (placeholder photos), keep it out of search engines.
    robots: catalog.preview || catalog.source !== 'supabase' ? { index: false, follow: false } : undefined,
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#000000' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const catalog = await getCatalog();
  // Categories with stock; if the catalog can't be read, still show every category.
  const found = activeCollections(catalog);
  const active = found.length ? found : COLLECTIONS;
  const hasSale = (collectionView(catalog, 'rebajas')?.products.length ?? 0) > 0;
  const groups: MenuGroup[] = GROUPS.map(g => ({
    key: g.key,
    label: g.label,
    links: [
      ...(g.key === 'ropa' ? [{ href: '/coleccion/nuevos', label: 'Nueva colección', strong: true }] : []),
      ...(g.key === 'ropa' && hasSale ? [{ href: '/coleccion/rebajas', label: 'Rebajas', strong: true, sale: true }] : []),
      ...active.filter(c => c.group === g.key).map(c => ({ href: `/coleccion/${c.slug}`, label: c.title, promo: collectionPromo(c.slug)?.label })),
      { href: `/coleccion/${g.key}`, label: `Ver todo ${g.label.toLowerCase()}` },
    ],
  }));

  return (
    <html lang="es">
      <body>
        <GoogleTagManagerNoScript />
        <GoogleTagManager />
        <Providers>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Saltar al contenido</a>
          <AnnouncementBar />
          <Header />
          <MenuDrawer groups={groups} />
          <CartDrawer cardPayments={cardPaymentsReady()} />
          <main id="main">{children}</main>
          <Footer />
          <PromoPopup active={!!WELCOME_POPUP} />
          <CookieNotice />
          <InsightsTracker />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
