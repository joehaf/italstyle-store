// Copied verbatim from joehaf/italstyle-dashboard src/utils/categoryNorm.ts.
// Keep the two in sync: the store and the dashboard must agree on categories.

const CATEGORY_MAP: Record<string, string> = {
  'SHIRT': 'Shirt', 'shirt': 'Shirt', 'Shirt': 'Shirt',
  'TROUSERS': 'Trousers', 'trousers': 'Trousers', 'Trousers': 'Trousers',
  'BLAZER': 'Blazer', 'blazer': 'Blazer', 'Blazer': 'Blazer',
  'MODULAR JACKET': 'Modular Jacket', 'modular jacket': 'Modular Jacket', 'Modular Jacket': 'Modular Jacket',
  'MODULAR PANTS': 'Modular Pants', 'modular pants': 'Modular Pants', 'Modular Pants': 'Modular Pants',
  'MODULAR VEST': 'Modular Vest', 'modular vest': 'Modular Vest', 'Modular Vest': 'Modular Vest',
  'KNITWEAR': 'Knitwear', 'knitwear': 'Knitwear', 'Knitwear': 'Knitwear',
  'KNITWEAR S/S': 'Knitwear S/S', 'knitwear s/s': 'Knitwear S/S', 'Knitwear S/S': 'Knitwear S/S',
  'KNITWEAR SS': 'Knitwear S/S', 'knitwear ss': 'Knitwear S/S', 'Knitwear SS': 'Knitwear S/S',
  'KNITWEAR S-S': 'Knitwear S/S', 'Knitwear S-S': 'Knitwear S/S',
  'T-SHIRT': 'T-Shirt', 't-shirt': 'T-Shirt', 'T-Shirt': 'T-Shirt', 'TSHIRT': 'T-Shirt', 'Tshirt': 'T-Shirt',
  'POLO': 'Polo', 'polo': 'Polo', 'Polo': 'Polo',
  'SUIT': 'Suit', 'suit': 'Suit', 'Suit': 'Suit',
  'BELT': 'Belt', 'belt': 'Belt', 'Belt': 'Belt',
  'TIE': 'Tie', 'tie': 'Tie', 'Tie': 'Tie',
  'BOW TIE': 'Bow Tie', 'bow tie': 'Bow Tie', 'Bow Tie': 'Bow Tie',
  'POCHETTE': 'Pochette', 'pochette': 'Pochette', 'Pochette': 'Pochette',
  'SHOES': 'Shoes', 'shoes': 'Shoes', 'Shoes': 'Shoes',
  'OUTERWEAR': 'Outerwear', 'outerwear': 'Outerwear', 'Outerwear': 'Outerwear',
  'SOCKS': 'Socks', 'socks': 'Socks', 'Socks': 'Socks',
  'HAT': 'Hat', 'hat': 'Hat', 'Hat': 'Hat',
  'SUNGLASSES': 'Sunglasses', 'sunglasses': 'Sunglasses', 'Sunglasses': 'Sunglasses',
  'SHORT': 'Short', 'short': 'Short', 'Short': 'Short',
  'SWIMWEAR': 'Swimwear', 'swimwear': 'Swimwear', 'Swimwear': 'Swimwear', 'SWIM WEAR': 'Swimwear',
  'UNDERWEAR': 'Underwear', 'underwear': 'Underwear', 'Underwear': 'Underwear',

  // ── Italstyle proforma GROUP labels ────────────────────────────────────────
  // normalizeCategory() upper-cases before the second lookup, so the UPPERCASE
  // key alone covers every casing variant of these.
  // Folded into existing canonical categories:
  'MODULAR TROUSERS': 'Modular Pants',      // same garment as MODULAR PANTS
  'BELTS': 'Belt',                          // plural
  'SHOE': 'Shoes',                          // singular
  'JACKET': 'Blazer',
  'OVERSHIRT': 'Outerwear',
  'DRESS': 'Suit',                          // Italian "abito" — suit sizes 44-58
  'KNITWEAR SHORT SLEEVE': 'Knitwear S/S',
  'KNITWEAR MC': 'Knitwear S/S',            // "maniche corte" = short sleeve
  // Categories of their own (no existing canonical equivalent). Listed here so
  // casing variants collapse to one bucket instead of relying on the
  // title-case fallback, which would split SWEATSHIRT/Sweatshirt/sweatshirt.
  'CLUTCH BAG': 'Clutch Bag',               // a bag — deliberately NOT Pochette
  'SWEATSHIRT': 'Sweatshirt',
  'SUSPENDERS': 'Suspenders',
};

/** Every category name normalizeCategory can map to. */
export const CANONICAL_CATEGORIES: ReadonlySet<string> = new Set(Object.values(CATEGORY_MAP));

export function normalizeCategory(raw: string | null | undefined): string {
  if (!raw) return 'Other';
  const trimmed = String(raw).trim();
  if (CATEGORY_MAP[trimmed]) return CATEGORY_MAP[trimmed];
  // Try uppercase match
  const upper = trimmed.toUpperCase();
  if (CATEGORY_MAP[upper]) return CATEGORY_MAP[upper];
  // Plural spelling of a known category (SUITS → Suit, BLAZERS, TIES …).
  // InterFuerza uses both forms for the same products, and an unmapped plural
  // would otherwise become a separate category.
  if (upper.endsWith('ES') && CATEGORY_MAP[upper.slice(0, -2)]) return CATEGORY_MAP[upper.slice(0, -2)];
  if (upper.endsWith('S') && CATEGORY_MAP[upper.slice(0, -1)]) return CATEGORY_MAP[upper.slice(0, -1)];
  // Title-case fallback
  return trimmed
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}

export const CODE_PREFIX_CATEGORY: Record<string, string> = {
  'CONC': 'Shirt',   'XUTC': 'Shirt',   'XUOC': 'Shirt',
  'XUTP': 'Trousers','CPEP': 'Trousers', 'YUTP': 'Trousers',
  'XUTG': 'Blazer',  'YUTG': 'Blazer',
  'CONG': 'Modular Jacket',
  'CONP': 'Modular Pants',
  'CPEM': 'Knitwear','XUTM': 'Knitwear','XUOM': 'Knitwear',
  'CONU': 'Belt',
  'CONT': 'Tie',     'XUTT': 'Tie',
  'CONY': 'Pochette','XUOY': 'Pochette',
  'CONI': 'T-Shirt', 'XUTI': 'T-Shirt', 'XUOI': 'T-Shirt',
  'XUTB': 'Outerwear','XUOB': 'Outerwear',
  'XUTK': 'Shoes',   'CONK': 'Shoes',
  'XUOS': 'Polo',    'XUTS': 'Polo',
  'CONA': 'Suit',    'XUTA': 'Suit',
  'XUTQ': 'Sunglasses',
  'XUOG': 'Blazer',
  'XUOP': 'Trousers',
};

export function categoryFromCode(code: string): string {
  const prefix = code.substring(0, 4).toUpperCase();
  return CODE_PREFIX_CATEGORY[prefix] ?? 'Other';
}
