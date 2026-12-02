/**
 * Photos added by hand, for products with no Dan John match (no imported
 * photos) or a wrong one. Files live in public/products/. Imported photos take
 * precedence unless the entry says `replace: true`.
 * `colors`: the Spanish colour labels shown on the site that this entry
 * matches (several, when InterFuerza's colour name isn't certain).
 * `name`, `description`, `composition`: optional Spanish texts, used while
 * the product has none.
 * `replace: true`: these photos and texts win over what the import attached
 * (for products that were matched to the wrong Dan John item).
 */
export interface ManualImages {
  style: string; colors: string[]; alt: string; images: string[];
  name?: string; description?: string; composition?: string; replace?: boolean;
}

const photos = (dir: string, n: number) => Array.from({ length: n }, (_, i) => `/products/${dir}/${i + 1}.jpg`);

export const MANUAL_IMAGES: ManualImages[] = [
  { style: 'CONG50-R300', colors: ['Negro'], alt: 'Saco cruzado negro', images: photos('cong50-r300-negro', 4) },
  // Linen drawstring bermudas (photos and text: danjohn.rs)
  { ...cper05('azul marino'), colors: ['Azul marino', 'Azul', 'Navy', 'Blu', 'Blue'], images: photos('cper05-1620-azul-marino', 4) },
  { ...cper05('beige'), colors: ['Arena', 'Sand', 'Beige', 'Sabbia'], images: photos('cper05-1620-arena', 3) },
  // The import had matched the white one to another bermuda ("con pinces", light blue): replace it.
  { ...cper05('blanca'), colors: ['Blanco', 'Bianco', 'Off white', 'Off-white', 'Crema'], images: photos('cper05-1620-blanco', 3), replace: true },
];

function cper05(color: string) {
  const name = `Bermuda de lino con cordón ${color}`;
  return {
    style: 'CPER05-1620', alt: name, name,
    description: 'Bermuda casual de mezcla de lino y algodón, perfecta para los días de verano y los looks relajados. El lavado en prenda le da al tejido un aspecto natural y más suavidad, y la cintura ajustable con cordón ofrece la máxima comodidad. Su diseño minimalista combina fácilmente con camisetas, polos y camisas de lino.',
    composition: '55% lino, 45% algodón',
  };
}

export function manualImages(style: string, colorLabel: string): ManualImages | undefined {
  const s = style.trim().toUpperCase(), c = colorLabel.trim().toLowerCase();
  return MANUAL_IMAGES.find(m => m.style.toUpperCase() === s && m.colors.some(x => x.toLowerCase() === c));
}
