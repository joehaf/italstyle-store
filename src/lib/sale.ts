/**
 * Sales set in /admin/productos. A product (style + colour) can have either
 * a % off or one fixed sale price; never both.
 */
export interface SaleFields { sale_percent?: number | string | null; sale_price?: number | string | null }

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Price after the sale; the regular price when there is no valid sale. */
export function salePrice(regular: number, s: SaleFields): number {
  const fixed = Number(s.sale_price);
  if (s.sale_price != null && Number.isFinite(fixed) && fixed > 0 && fixed < regular) return r2(fixed);
  const pct = Number(s.sale_percent);
  if (s.sale_percent != null && Number.isFinite(pct) && pct > 0 && pct < 100) return r2(regular * (1 - pct / 100));
  return regular;
}

/** Rounded % off for the badge ("-30%"), or null. */
export function percentOff(regular: number, price: number): number | null {
  if (!(regular > 0) || !(price < regular)) return null;
  const pct = Math.round((1 - price / regular) * 100);
  return pct >= 1 ? pct : null;
}
