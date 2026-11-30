/**
 * Photos added by hand for products that have no Dan John match (and so no
 * imported photos). Files live in public/products/. Used only while the
 * product has no photos in the database; imported photos take precedence.
 * `color` is the Spanish colour label shown on the site (e.g. "Negro").
 */
export interface ManualImages { style: string; color: string; alt: string; images: string[] }

export const MANUAL_IMAGES: ManualImages[] = [
  {
    style: 'CONG50-R300', color: 'Negro', alt: 'Saco cruzado negro',
    images: [1, 2, 3, 4].map(n => `/products/cong50-r300-negro/${n}.jpg`),
  },
];

export function manualImages(style: string, colorLabel: string): ManualImages | undefined {
  const s = style.trim().toUpperCase(), c = colorLabel.trim().toLowerCase();
  return MANUAL_IMAGES.find(m => m.style.toUpperCase() === s && m.color.toLowerCase() === c);
}
