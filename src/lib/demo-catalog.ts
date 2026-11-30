/**
 * Local-development sample data, shaped like the real Supabase rows (style
 * codes, Italian colours, sizes and prices modelled on the first real sync).
 * Used ONLY when SUPABASE_URL is not set and NODE_ENV !== 'production'.
 */
import type { CatalogRows, ProductRow, VariantRow } from './catalog';

const SPECS: Array<[string, string, string[], string[], number]> = [
  // category, style code, colours, sizes, price
  ['Suit', 'CONA14-R300', ['Blu', 'Nero', 'Grigio'], ['44', '46', '48', '50', '52', '54', '56', '58'], 269.99],
  ['Suit', 'CONA04-R310', ['Navy', 'Antracite'], ['46', '48', '50', '52', '54', '56'], 289.99],
  ['Modular Jacket', 'CONG80-R008', ['Blu', 'Grigio scuro'], ['46', '48', '50', '52', '54', '56', '58'], 189.99],
  ['Modular Pants', 'CONP80-R008', ['Blu', 'Grigio scuro'], ['44', '46', '48', '50', '52', '54', '56'], 89.99],
  ['Blazer', 'XUTG12-3021', ['Beige', 'Navy'], ['46', '48', '50', '52', '54', '56'], 199.99],
  ['Blazer', 'XUOG31-3040', ['Sabbia'], ['46', '48', '50', '52', '54'], 219.99],
  ['Shirt', 'CONC11-1101', ['Bianco', 'Celeste'], ['37', '38', '39', '40', '41', '42', '43', '44'], 54.99],
  ['Shirt', 'CONC11-1103', ['Bianco', 'Celeste', 'Rosa'], ['37', '38', '39', '40', '41', '42', '43'], 54.99],
  ['Shirt', 'XUTC40-1428', ['Chambray', 'Bianco'], ['S', 'M', 'L', 'XL', 'XXL', 'XXX'], 59.99],
  ['Trousers', 'XUTP12-6023', ['Verde', 'Blu'], ['44', '46', '48', '50', '52', '54', '56'], 79.99],
  ['Trousers', 'CPEP05-6011', ['Sabbia', 'Grigio'], ['44', '46', '48', '50', '52', '54'], 74.99],
  ['Bermuda', 'XUTP77-6090', ['Panna', 'Navy'], ['44', '46', '48', '50', '52'], 49.99],
  ['Knitwear', 'XUTM56-4033', ['Panna', 'Royal', 'Salvia'], ['S', 'M', 'L', 'XL', 'XXL', 'XXX'], 69.99],
  ['Knitwear', 'XUTM10-4035', ['Celeste', 'Salvia'], ['S', 'M', 'L', 'XL', 'XXL'], 64.99],
  ['Knitwear S/S', 'XUTM54-1428', ['Bianco', 'Royal'], ['S', 'M', 'L', 'XL', 'XXL', 'XXX'], 49.99],
  ['Polo', 'XUOS22-2031', ['Navy', 'Bianco', 'Verde'], ['S', 'M', 'L', 'XL', 'XXL'], 44.99],
  ['T-Shirt', 'XUTI03-2014', ['Navy', 'Panna', 'Salvia'], ['S', 'M', 'L', 'XL', 'XXL', 'XXX'], 25.99],
  ['Outerwear', 'XUTB40-7012', ['Testa di moro', 'Navy'], ['S', 'M', 'L', 'XL', 'XXL'], 229.99],
  ['Swimwear', 'XUTH02-6227', ['Turchese scuro', 'Verde'], ['S', 'M', 'L', 'XL', 'XXL'], 49.99],
  ['Tie', 'CONT01-9001', ['Blu', 'Bordeaux', 'Grigio'], ['UNI'], 39.99],
  ['Pochette', 'CONY02-9101', ['Bianco', 'Blu'], ['UNI'], 19.99],
  ['Belt', 'CONU03-8201', ['Testa di moro', 'Nero'], ['100', '105', '110', '115', '120', '125'], 49.99],
  ['Shoes', 'XUTK33-0006', ['Testa di moro', 'Blu', 'Sabbia'], ['39', '40', '41', '42', '43', '44', '45'], 149.99],
  ['Shoes', 'YUOK04-0610', ['Nero'], ['40', '41', '42', '43', '44', '45'], 169.99],
  ['Socks', 'XUTZ01-0101', ['Navy', 'Grigio'], ['40/41', '42/43', '44/45'], 16.99],
];

const ALPHA = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXX'];
const sortKey = (s: string) => {
  const n = parseFloat(s);
  if (Number.isFinite(n)) return Math.round(n * 10);
  const i = ALPHA.indexOf(s);
  return i >= 0 ? 10_000 + i : 10_100;
};

export function buildDemoRows(): CatalogRows {
  const products: ProductRow[] = [];
  const variants: VariantRow[] = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  SPECS.forEach(([category, style, colors, sizes, price], si) => {
    colors.forEach((color, ci) => {
      const id = `demo-${si}-${ci}`;
      const slug = `${category}-${color}-${style}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      products.push({
        id, style_code: style, color, category, slug, name_es: null, description_es: null,
        composition: null, care: null, fit: null, status: 'draft', featured: false,
      });
      const daysAgo = Math.floor(rnd() * 120);
      for (const size of sizes) {
        const r = rnd();
        const stock = r < 0.18 ? 0 : Math.ceil(r * 4);
        variants.push({
          product_id: id, size, size_sort: sortKey(size), price,
          stock_online: stock,
          stock_by_bodega: { BodegaMultiplaza: Math.max(0, stock - 1), 'Bodega Principal': stock > 0 ? 1 : 0 },
          ifx_created_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
        });
      }
    });
  });
  // Grey stand-in photo: lists only show products that have one.
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 3 4'><rect width='3' height='4' fill='%23E7E5E1'/></svg>";
  const images = products.map(p => ({ product_id: p.id, url: `data:image/svg+xml,${svg}`, position: 0, alt_es: null }));
  return { products, variants, images, preview: true };
}
