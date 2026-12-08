/**
 * Customer-facing names for InterFuerza data: Spanish category names, the
 * menu's collections, and colour names/swatches. InterFuerza colours are the
 * brand's Italian names (Bianco, Blu, Testa di moro…).
 */

type Gender = 'm' | 'f';
interface CategoryInfo { es: string; gender: Gender; plural?: boolean }

/** Keyed by normalizeCategory() output. Unknown categories fall back to the raw name. */
export const CATEGORY_ES: Record<string, CategoryInfo> = {
  'Suit': { es: 'Traje', gender: 'm' },
  'Modular Jacket': { es: 'Saco modular', gender: 'm' },
  'Modular Pants': { es: 'Pantalón modular', gender: 'm' },
  'Modular Vest': { es: 'Chaleco modular', gender: 'm' },
  'Modular Waistcoat': { es: 'Chaleco modular', gender: 'm' },
  'Blazer': { es: 'Saco', gender: 'm' },
  'Shirt': { es: 'Camisa', gender: 'f' },
  'Trousers': { es: 'Pantalón', gender: 'm' },
  'Bermuda': { es: 'Bermuda', gender: 'f' },
  'Short': { es: 'Short', gender: 'm' },
  'Knitwear': { es: 'Suéter', gender: 'm' },
  'Knitwear S/S': { es: 'Suéter de manga corta', gender: 'm' },
  'Sweatshirt': { es: 'Sudadera', gender: 'f' },
  'Vest': { es: 'Chaleco', gender: 'm' },
  'Gilet': { es: 'Chaleco acolchado', gender: 'm' },
  'Outerwear': { es: 'Chaqueta', gender: 'f' },
  'Polo': { es: 'Polo', gender: 'm' },
  'T-Shirt': { es: 'Camiseta', gender: 'f' },
  'Swimwear': { es: 'Traje de baño', gender: 'm' },
  'Swimsuit': { es: 'Traje de baño', gender: 'm' },
  'Underwear': { es: 'Bóxer', gender: 'm' },
  'Socks': { es: 'Medias', gender: 'f', plural: true },
  'Tie': { es: 'Corbata', gender: 'f' },
  'Bow Tie': { es: 'Corbatín', gender: 'm' },
  'Pochette': { es: 'Pañuelo de bolsillo', gender: 'm' },
  'Belt': { es: 'Cinturón', gender: 'm' },
  'Braces': { es: 'Tirantes', gender: 'm', plural: true },
  'Suspenders': { es: 'Tirantes', gender: 'm', plural: true },
  'Bag': { es: 'Bolso', gender: 'm' },
  'Clutch Bag': { es: 'Bolso de mano', gender: 'm' },
  'Wallet': { es: 'Billetera', gender: 'f' },
  'Bracelet': { es: 'Pulsera', gender: 'f' },
  'Cufflinks': { es: 'Gemelos', gender: 'm', plural: true },
  'Scarf': { es: 'Bufanda', gender: 'f' },
  'Hat': { es: 'Gorra', gender: 'f' },
  'Shoes': { es: 'Zapatos', gender: 'm', plural: true },
  'Sunglasses': { es: 'Gafas de sol', gender: 'f', plural: true },
  'Eyewear': { es: 'Gafas', gender: 'f', plural: true },
};

export type GroupKey = 'ropa' | 'accesorios';
export const GROUPS: Array<{ key: GroupKey; label: string }> = [
  { key: 'ropa', label: 'Ropa' },
  { key: 'accesorios', label: 'Accesorios' },
];

export interface CollectionDef {
  slug: string;
  title: string;
  group: GroupKey;
  categories: string[];
}

/**
 * The menu's lists, in order. Ropa = the 8 clothing categories; everything
 * else is under Accesorios. Trajes also takes every modular jacket / trousers /
 * waistcoat that has its matching partner in stock; unpaired modular waistcoats go to Gilets (see suitKey in catalog.ts);
 * unpaired modular jackets fall back to Blazers, unpaired trousers to Pantalones.
 */
export const COLLECTIONS: CollectionDef[] = [
  { slug: 'trajes', title: 'Trajes', group: 'ropa', categories: ['Suit'] },
  { slug: 'blazers', title: 'Blazers', group: 'ropa', categories: ['Blazer', 'Modular Jacket'] },
  { slug: 'camisas', title: 'Camisas', group: 'ropa', categories: ['Shirt'] },
  { slug: 'knitwear', title: 'Knitwear', group: 'ropa', categories: ['Knitwear', 'Knitwear S/S', 'Sweatshirt'] },
  { slug: 'pantalones', title: 'Pantalones', group: 'ropa', categories: ['Trousers', 'Bermuda', 'Short', 'Modular Pants'] },
  { slug: 'outerwear', title: 'Outerwear', group: 'ropa', categories: ['Outerwear'] },
  { slug: 'gilets', title: 'Gilets', group: 'ropa', categories: ['Vest', 'Gilet', 'Modular Vest', 'Modular Waistcoat'] },
  { slug: 't-shirts', title: 'T-Shirts', group: 'ropa', categories: ['T-Shirt'] },
  { slug: 'polos', title: 'Polos', group: 'ropa', categories: ['Polo'] },
  { slug: 'swimwear', title: 'Swimwear', group: 'ropa', categories: ['Swimwear', 'Swimsuit'] },
  { slug: 'zapatos', title: 'Zapatos', group: 'ropa', categories: ['Shoes'] },
  { slug: 'corbatas-y-panuelos', title: 'Corbatas y pañuelos', group: 'accesorios', categories: ['Tie', 'Bow Tie', 'Pochette'] },
  { slug: 'cinturones-y-tirantes', title: 'Cinturones y tirantes', group: 'accesorios', categories: ['Belt', 'Braces', 'Suspenders'] },
  { slug: 'bolsos-y-billeteras', title: 'Bolsos y billeteras', group: 'accesorios', categories: ['Bag', 'Clutch Bag', 'Wallet'] },
  { slug: 'joyeria', title: 'Pulseras y gemelos', group: 'accesorios', categories: ['Bracelet', 'Cufflinks'] },
  { slug: 'gorras-y-bufandas', title: 'Gorras y bufandas', group: 'accesorios', categories: ['Hat', 'Scarf'] },
  { slug: 'gafas', title: 'Gafas', group: 'accesorios', categories: ['Sunglasses', 'Eyewear'] },
  { slug: 'ropa-interior-y-medias', title: 'Ropa interior y medias', group: 'accesorios', categories: ['Underwear', 'Socks'] },
];

/** Old collection URLs → new ones (next.config redirects). */
export const COLLECTION_REDIRECTS: Record<string, string> = {
  'sacos': 'blazers', 'tejidos': 'knitwear', 'chalecos': 'gilets', 'bano-y-ropa-interior': 'swimwear',
  'chaquetas-y-abrigos': 'outerwear', 'polos-y-camisetas': 't-shirts',
};

/** Plural labels for the sub-category chips on a collection page. */
export const CATEGORY_PLURAL_ES: Record<string, string> = {
  'Suit': 'Trajes completos', 'Modular Jacket': 'Sacos modulares', 'Modular Pants': 'Pantalones modulares',
  'Modular Vest': 'Chalecos modulares', 'Modular Waistcoat': 'Chalecos modulares',
  'Blazer': 'Blazers', 'Shirt': 'Camisas', 'Outerwear': 'Chaquetas', 'Shoes': 'Zapatos',
  'Trousers': 'Pantalones', 'Bermuda': 'Bermudas', 'Short': 'Shorts',
  'Knitwear': 'Suéteres', 'Knitwear S/S': 'Manga corta', 'Sweatshirt': 'Sudaderas',
  'Vest': 'Gilets clásicos', 'Gilet': 'Acolchados', 'Polo': 'Polos', 'T-Shirt': 'Camisetas',
  'Swimwear': 'Baño', 'Swimsuit': 'Baño', 'Underwear': 'Ropa interior', 'Socks': 'Medias',
  'Tie': 'Corbatas', 'Bow Tie': 'Corbatines', 'Pochette': 'Pañuelos',
  'Belt': 'Cinturones', 'Braces': 'Tirantes', 'Suspenders': 'Tirantes',
  'Bag': 'Bolsos', 'Clutch Bag': 'Bolsos de mano', 'Wallet': 'Billeteras',
  'Bracelet': 'Pulseras', 'Cufflinks': 'Gemelos', 'Hat': 'Gorras', 'Scarf': 'Bufandas',
  'Sunglasses': 'Gafas de sol', 'Eyewear': 'Gafas',
};

export function collectionOfCategory(category: string): CollectionDef | undefined {
  return COLLECTIONS.find(c => c.categories.includes(category));
}

// ─── Colours ────────────────────────────────────────────────────────────────

/**
 * How the Spanish colour word agrees with the garment:
 *  'o'   blanco → blanca / blancos / blancas
 *  'e'   verde → verdes (no gender)
 *  'c'   azul → azules, gris → grises (consonant ending)
 *  'inv' invariable: compound ("azul marino") or noun-colour ("crema", "arena")
 */
type Agreement = 'o' | 'e' | 'c' | 'inv';
interface ColorInfo { es: string; hex: string; agree: Agreement }

const C = (es: string, hex: string, agree: Agreement): ColorInfo => ({ es, hex, agree });

/** Keyed by lower-cased Italian (or English) name as InterFuerza sends it. */
const COLORS: Record<string, ColorInfo> = {
  'bianco': C('blanco', '#FFFFFF', 'o'), 'white': C('blanco', '#FFFFFF', 'o'),
  'nero': C('negro', '#111111', 'o'), 'black': C('negro', '#111111', 'o'),
  'blu': C('azul', '#22305A', 'c'), 'blue': C('azul', '#22305A', 'c'),
  'navy': C('azul marino', '#1F2A44', 'inv'), 'blu navy': C('azul marino', '#1F2A44', 'inv'),
  'blu scuro': C('azul oscuro', '#1A2238', 'inv'), 'blu notte': C('azul noche', '#161C2E', 'inv'),
  'royal': C('azul rey', '#2A4DA8', 'inv'), 'avio': C('azul avio', '#5C7896', 'inv'),
  'petrolio': C('azul petróleo', '#1F4E5A', 'inv'),
  'celeste': C('celeste', '#A9C7E3', 'e'), 'azzurro': C('celeste', '#8FB8DE', 'e'), 'light blue': C('celeste', '#A9C7E3', 'e'),
  'grigio': C('gris', '#8A8A8A', 'c'), 'grey': C('gris', '#8A8A8A', 'c'), 'gray': C('gris', '#8A8A8A', 'c'),
  'grigio scuro': C('gris oscuro', '#4A4A4A', 'inv'), 'grigio chiaro': C('gris claro', '#C4C4C4', 'inv'),
  'grigio medio': C('gris medio', '#8A8A8A', 'inv'),
  'antracite': C('antracita', '#3A3D40', 'inv'), 'tortora': C('gris topo', '#9E9285', 'inv'),
  'beige': C('beige', '#D8C8A8', 'inv'), 'panna': C('crema', '#F1EAD8', 'inv'), 'crema': C('crema', '#F1EAD8', 'inv'),
  'sabbia': C('arena', '#CDBA96', 'inv'), 'sand': C('arena', '#CDBA96', 'inv'), 'corda': C('cuerda', '#C9B48E', 'inv'), 'lino': C('lino', '#D9CDB4', 'inv'),
  'cammello': C('camel', '#B88A55', 'inv'), 'camel': C('camel', '#B88A55', 'inv'),
  'tabacco': C('tabaco', '#7A5230', 'inv'), 'fango': C('barro', '#6E5E4E', 'inv'),
  'marrone': C('marrón', '#5B3A24', 'c'), 'brown': C('marrón', '#5B3A24', 'c'),
  'testa di moro': C('marrón oscuro', '#3B2A20', 'inv'), 'moro': C('marrón oscuro', '#3B2A20', 'inv'),
  'cuoio': C('cuero', '#8A5A30', 'inv'),
  'verde': C('verde', '#3F6B4A', 'e'), 'green': C('verde', '#3F6B4A', 'e'),
  'verde scuro': C('verde oscuro', '#24412D', 'inv'), 'militare': C('verde militar', '#4B5320', 'inv'),
  'oliva': C('oliva', '#6B6B3A', 'inv'), 'salvia': C('salvia', '#9DAA8D', 'inv'), 'menta': C('menta', '#BFE0CF', 'inv'),
  'ghiaccio': C('hielo', '#E3ECF1', 'inv'), 'chambray': C('chambray', '#8EA6C2', 'inv'),
  'rosso': C('rojo', '#9E1B1E', 'o'), 'red': C('rojo', '#9E1B1E', 'o'),
  'bordeaux': C('burdeos', '#5E1A24', 'inv'), 'bordo': C('burdeos', '#5E1A24', 'inv'), 'vinaccia': C('vino', '#5A1F2B', 'inv'),
  'rosa': C('rosa', '#E8B9C0', 'inv'), 'pink': C('rosa', '#E8B9C0', 'inv'),
  'giallo': C('amarillo', '#E2C044', 'o'), 'senape': C('mostaza', '#C49A2C', 'inv'),
  'arancio': C('naranja', '#D9772B', 'inv'), 'arancione': C('naranja', '#D9772B', 'inv'),
  'viola': C('morado', '#5B3C6E', 'o'), 'lilla': C('lila', '#B9A3CF', 'inv'),
  'turchese': C('turquesa', '#2C9A9A', 'inv'), 'turchese scuro': C('turquesa oscuro', '#1E6E70', 'inv'),
  'oro': C('dorado', '#B89B5E', 'o'), 'argento': C('plateado', '#B8B8B8', 'o'),
  'fantasia': C('estampado', '#9A9999', 'o'), 'multicolor': C('multicolor', '#9A9999', 'inv'),
  // Chinos CPEP01-2600 (Dan John's English names), hex taken from the product photos
  'light blu': C('azul pizarra', '#5A6380', 'inv'), 'skyblu': C('celeste', '#BCCDE6', 'e'),
  'light grey': C('gris claro', '#C9C9CC', 'inv'), 'gesso': C('piedra', '#D6CEC6', 'inv'),
  'cream': C('crema', '#DCCFB5', 'inv'), 'taupe': C('topo', '#A69287', 'inv'),
  // Other colours InterFuerza sends that weren't known (they showed as grey)
  'avion': C('azul avio', '#5C7896', 'inv'), 'denim': C('denim', '#3E5F8A', 'inv'),
  'lightgreen': C('verde claro', '#A8C3A0', 'inv'), 'light green': C('verde claro', '#A8C3A0', 'inv'),
  'blu medio': C('azul medio', '#34508A', 'inv'), 'blu chiaro': C('azul claro', '#7E9CC6', 'inv'),
  'cielo': C('celeste', '#9EC3E6', 'e'), 'carta da zucchero': C('azul empolvado', '#8FA9C6', 'inv'),
  'indaco': C('índigo', '#2E3A6E', 'inv'), 'burro': C('mantequilla', '#EFE3B8', 'inv'),
  'mastice': C('masilla', '#C8B99A', 'inv'), 'turtle': C('gris topo', '#9E9285', 'inv'),
  'grigiomelange': C('gris jaspeado', '#9A9A9A', 'inv'), 'grigio melange': C('gris jaspeado', '#9A9A9A', 'inv'),
  'miele': C('miel', '#C89B4B', 'inv'), 'perla': C('perla', '#E6E3DC', 'inv'),
};

/** Two-colour items ("Blu-Bordeaux", "Bianco/grigio"): each part separately. */
const parts = (raw: string) => raw.split(/\s*[-/]\s*/).filter(Boolean);

export function colorInfo(raw: string): ColorInfo | null {
  return COLORS[raw.trim().toLowerCase()] ?? null;
}

/** Spanish colour name for labels ("Color: Azul marino"). Unknown → as InterFuerza sends it. */
export function colorLabel(raw: string): string {
  const info = colorInfo(raw);
  const split = parts(raw);
  const s = info ? info.es
    : split.length > 1 && split.every(p => colorInfo(p)) ? split.map(p => colorInfo(p)!.es).join(' y ')
    : raw.trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Swatch colour (a CSS background); two colours are split half and half; unknown colours get a neutral grey. */
export function colorHex(raw: string): string {
  const info = colorInfo(raw);
  if (info) return info.hex;
  const split = parts(raw).map(p => colorInfo(p)?.hex);
  if (split.length === 2 && split.every(Boolean)) return `linear-gradient(135deg, ${split[0]} 50%, ${split[1]} 50%)`;
  return '#BDBDBD';
}

/**
 * Names stored before a colour was known end with InterFuerza's word
 * ("Pantalón chino ligero light blu"): put the Spanish colour in its place.
 */
export function fixColorInName(name: string, rawColor: string, category: string): string {
  const raw = rawColor.trim().toLowerCase();
  if (!raw || !colorInfo(raw) || !name.toLowerCase().endsWith(` ${raw}`)) return name;
  const es = colorPhrase(raw, CATEGORY_ES[category]?.gender ?? 'm');
  return es === raw ? name : name.slice(0, name.length - raw.length) + es;
}

function agree(info: ColorInfo, gender: Gender, plural: boolean): string {
  const w = info.es;
  switch (info.agree) {
    case 'inv': return w;
    case 'o': return w.slice(0, -1) + (gender === 'f' ? 'a' : 'o') + (plural ? 's' : '');
    case 'e': return plural ? w + 's' : w;
    case 'c': {
      if (!plural) return w;
      return w.endsWith('ón') ? w.slice(0, -2) + 'ones' : w + 'es';
    }
  }
}

/** Spanish colour agreeing with a noun: colorPhrase('Bianco','f') → 'blanca'; 'Blu-Bordeaux' → 'azul-burdeos'. */
export function colorPhrase(rawColor: string, gender: Gender, plural = false): string {
  const raw = rawColor.trim();
  const info = colorInfo(raw);
  if (info) return agree(info, gender, plural);
  if (raw.includes('-')) return raw.split('-').map(part => colorPhrase(part, gender, plural)).join('-');
  return raw.toLowerCase();
}

/** "Camisa blanca", "Medias azules", "Traje azul marino". */
export function displayName(category: string, rawColor: string): string {
  const cat = CATEGORY_ES[category];
  const catName = cat?.es ?? category;
  const info = colorInfo(rawColor);
  if (!rawColor.trim()) return catName;
  if (!info) return `${catName} ${rawColor.trim().toLowerCase()}`;
  return `${catName} ${agree(info, cat?.gender ?? 'm', !!cat?.plural)}`;
}
