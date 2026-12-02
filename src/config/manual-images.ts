/**
 * Photos added by hand for products that have no Dan John match (and so no
 * imported photos). Files live in public/products/. Used only while the
 * product has no photos in the database; imported photos take precedence.
 * `colors`: the Spanish colour labels shown on the site that this entry
 * matches (several, when InterFuerza's colour name isn't certain).
 * `name`: optional Spanish name, used while the product has none.
 */
export interface ManualImages { style: string; colors: string[]; alt: string; name?: string; images: string[] }

const photos = (dir: string, n: number) => Array.from({ length: n }, (_, i) => `/products/${dir}/${i + 1}.jpg`);

export const MANUAL_IMAGES: ManualImages[] = [
  { style: 'CONG50-R300', colors: ['Negro'], alt: 'Saco cruzado negro', images: photos('cong50-r300-negro', 4) },
  // Linen drawstring bermudas (photos: danjohn.rs)
  { style: 'CPER05-1620', colors: ['Azul marino', 'Azul', 'Navy', 'Blu', 'Blue'], alt: 'Bermuda de lino con cordón azul marino', name: 'Bermuda de lino con cordón azul marino', images: photos('cper05-1620-azul-marino', 4) },
  { style: 'CPER05-1620', colors: ['Arena', 'Sand', 'Beige', 'Sabbia'], alt: 'Bermuda de lino con cordón beige', name: 'Bermuda de lino con cordón beige', images: photos('cper05-1620-arena', 3) },
];

export function manualImages(style: string, colorLabel: string): ManualImages | undefined {
  const s = style.trim().toUpperCase(), c = colorLabel.trim().toLowerCase();
  return MANUAL_IMAGES.find(m => m.style.toUpperCase() === s && m.colors.some(x => x.toLowerCase() === c));
}
