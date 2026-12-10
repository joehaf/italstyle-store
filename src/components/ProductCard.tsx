import Link from 'next/link';
import type { CardProduct } from '@/lib/catalog-types';
import { promoFor } from '@/config/promos';
import { money } from '@/config/store';
import { FavButton } from './FavButton';
import { ProductImage } from './ProductImage';

/** Design product card: 3:4 photo, badge, heart, name, price; grid variant adds quick sizes + colour dots. */
export function ProductCard({ p, variant = 'carousel', badge }: { p: CardProduct; variant?: 'carousel' | 'grid'; badge?: string | null }) {
  const href = `/producto/${p.slug}`;
  const label = badge === undefined ? (p.isNew ? 'Nuevo' : null) : badge;
  const sale = p.salePct ? `-${p.salePct}%` : null;
  // Promotions with a card badge (2 x $99 chinos): red, like a sale
  const promo = promoFor(p.category, p.styleCode);
  const deal = promo?.cardBadge ? promo.label : null;
  const pad = variant === 'grid' ? 'px-3' : '';
  return (
    <div className="card flex min-w-0 flex-col gap-2.5"
      data-ga-item={JSON.stringify({ sku: p.styleCode, name: p.name, price: p.price, category: p.category })}>
      <div className="relative">
        <Link prefetch={false} href={href} aria-label={p.name} tabIndex={-1}>
          <ProductImage src={p.image} alt2={p.image2} alt={p.name} />
        </Link>
        {sale || deal ? <span className="badge badge-sale">{sale ?? deal}</span> : label && <span className="badge">{label}</span>}
        <FavButton className="absolute right-0 top-0" item={{ slug: p.slug, name: p.name, price: p.price, image: p.image }} />
        {variant === 'grid' && p.sizes.length > 1 && (
          <div className="quick absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-1 bg-white/95 p-2.5" aria-label="Añadir rápido – talla">
            {p.sizes.map(s => s.inStock ? (
              <Link prefetch={false} key={s.size} href={`${href}?talla=${encodeURIComponent(s.size)}`}
                className="inline-flex h-8 min-w-9 items-center justify-center border border-line bg-white px-1.5 text-[11px] hover:border-ink">
                {s.size}
              </Link>
            ) : (
              <span key={s.size} className="inline-flex h-8 min-w-9 items-center justify-center border border-line bg-white px-1.5 text-[11px] text-disabled line-through">{s.size}</span>
            ))}
          </div>
        )}
      </div>
      <Link prefetch={false} href={href} className={`text-[13px] leading-snug ${pad}`}>{p.name}</Link>
      <div className={`flex gap-2 text-[13px] ${pad}`}>
        {p.compareAt
          ? <><span className="font-semibold text-sale">{money(p.price)}</span><span className="text-muted line-through">{money(p.compareAt)}</span></>
          : <span>{money(p.price)}</span>}
      </div>
      {variant === 'grid' && p.swatches.length > 1 && (
        <div className={`flex gap-1.5 ${pad}`}>
          {p.swatches.map(s => (
            <Link prefetch={false} key={s.slug} href={`/producto/${s.slug}`} title={s.label} aria-label={s.label}
              className={`h-3 w-3 rounded-full border ${s.current ? 'border-ink' : 'border-line'}`} style={{ background: s.hex }} />
          ))}
        </div>
      )}
    </div>
  );
}
