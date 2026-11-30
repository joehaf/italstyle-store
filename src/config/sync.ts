/**
 * Business rules for the InterFuerza → Supabase sync. Edit these values, not
 * the sync code. Run `npm run sync:dry` after any change to see its effect.
 */

/**
 * Bodegas (warehouses) whose stock the website may sell (plan §5).
 *
 * `null` = every bodega counts. That's a placeholder until you've seen the
 * real names: run the dry run, look at "Bodegas", then list the ones the
 * website may sell from, e.g. ['Tienda Multiplaza', 'Bodega Central'].
 * Names must match InterFuerza exactly (comparison ignores case and spaces at
 * the ends). Leave out in-transit or other-shop bodegas.
 *
 * Can be overridden without a code change with the ALLOWED_BODEGAS env var
 * (comma-separated).
 */
export const ALLOWED_BODEGAS: string[] | null = ['BodegaMultiplaza', 'Bodega Principal'];

/**
 * Units held back from the website per variant. 0 = sell every unit
 * InterFuerza reports (plan §5: staff confirm the shelf before shipping).
 * stock_online = max(0, sum of allowed bodegas − ONLINE_STOCK_BUFFER).
 */
export const ONLINE_STOCK_BUFFER = 0;

/**
 * Category allow-list, after normalizeCategory(). Anything else is skipped
 * and shown in the dry-run report under "Skipped categories", so you can
 * decide whether to add it here.
 */
export const ALLOWED_CATEGORIES: ReadonlySet<string> = new Set([
  'Shirt', 'Trousers', 'Blazer', 'Suit',
  'Modular Jacket', 'Modular Pants', 'Modular Vest',
  'Knitwear', 'Knitwear S/S', 'T-Shirt', 'Polo', 'Sweatshirt',
  'Outerwear', 'Short', 'Swimwear', 'Underwear', 'Socks',
  'Belt', 'Tie', 'Bow Tie', 'Pochette', 'Suspenders', 'Clutch Bag',
  'Shoes', 'Hat', 'Sunglasses',
  // Seen in the first real dry run (InterFuerza names normalizeCategory doesn't
  // fold into the ones above). Kept as their own categories so the dashboard's
  // shared categoryNorm doesn't change.
  'Swimsuit', 'Bermuda', 'Modular Waistcoat', 'Vest', 'Gilet',
  'Bag', 'Wallet', 'Bracelet', 'Cufflinks', 'Scarf', 'Braces', 'Eyewear',
]);

/**
 * Belt-and-braces: skip any item whose name, category or style code contains
 * one of these words (case- and accent-insensitive), even if its category is
 * allowed. Covers tailoring/alteration services and gift cards.
 */
export const EXCLUDED_KEYWORDS: readonly string[] = [
  'SASTRE', 'SASTRERIA', 'ARREGLO', 'ALTERACION', 'AJUSTE', 'RUEDO', 'BASTA',
  'TAILOR', 'ALTERATION', 'SERVICIO', 'SERVICE',
  'GIFT', 'GIFTCARD', 'TARJETA REGALO', 'CERTIFICADO', 'BONO', 'VOUCHER',
];

/**
 * Style-code (Marca) prefixes to keep off the website, e.g. a brand you don't
 * want online. Example: ['SPRAY'] skips every Marca starting with "SPRAY".
 */
export const EXCLUDED_STYLE_PREFIXES: readonly string[] = [];

/**
 * Style codes sold as ONE product: same garment under a different code or
 * fabric run. Key = code to merge, value = the code it merges into. Stock is
 * added together per colour and size; photos/descriptions come from any of them.
 */
export const STYLE_ALIASES: Readonly<Record<string, string>> = {
  'CONG80-R330': 'CONG86-R330',
  'CONG80-R300': 'CONG86-R330',
  'CONP02-R330': 'CONP02-R300',
  'CONP12-R330': 'CONP12-R300',
};

/** Fabric codes treated as the same cloth when pairing suit jackets and trousers. */
export const FABRIC_ALIASES: Readonly<Record<string, string>> = {
  R300: 'R330',
};

export function canonicalStyle(code: string, aliases: Readonly<Record<string, string>> = STYLE_ALIASES): string {
  const c = code.trim().toUpperCase();
  return aliases[c] ?? code.trim();
}

/** Abort without writing if a sync sees this much less than the last good run. */
export const MAX_DROP_FRACTION = 0.2;

/** Pause between InterFuerza requests: ~10 req / 10 s, half the 20 / 10 s limit. */
export const REQUEST_GAP_MS = 1000;

/** Hard cap on pages walked, same as the dashboard. */
export const MAX_PAGES = 500;

/**
 * For the Fixie usage estimate: 1 full + 4 stock refreshes a day. Fixie
 * Tricycle (free) = 500 requests + 100 MB a month; measured ~1 request and
 * ~0.33 MB per sync, so this uses about 150 requests + 50 MB.
 */
export const SYNCS_PER_DAY = 5;

/** Resolve the allowed bodegas, letting ALLOWED_BODEGAS env override the config. */
export function resolveAllowedBodegas(env = process.env): string[] | null {
  const fromEnv = env.ALLOWED_BODEGAS?.trim();
  if (fromEnv) return fromEnv.split(',').map(s => s.trim()).filter(Boolean);
  return ALLOWED_BODEGAS;
}
