/**
 * "Ceremonia" page (/coleccion/ceremonia, opened from the home banner):
 * everything for a black-tie event, in this order. Each block lists the
 * products that match it (in stock, with a photo). Edit the rules to change it.
 */
export interface CeremoniaBlock {
  key: string;
  label: string;   // filter chip on the page
  match: (p: { name: string; category: string; styleCode: string; colorLabel: string }) => boolean;
  /** Order inside the block: colours listed first come first. */
  colorOrder?: string[];
}

export const CEREMONIA = {
  slug: 'ceremonia',
  title: 'Ceremonia',
  blocks: [
    { key: 'esmoquin', label: 'Esmóquines', match: p => p.category === 'Suit' && /esmoquin|smoking/i.test(p.name), colorOrder: ['Negro', 'Azul'] },
    { key: 'camisa', label: 'Camisa', match: p => p.styleCode.toUpperCase() === 'CONC22-1101' },
    { key: 'corbatin', label: 'Corbatines', match: p => p.category === 'Bow Tie', colorOrder: ['Negro', 'Azul', 'Azul marino'] },
    { key: 'tirantes', label: 'Tirantes', match: p => p.category === 'Braces' || p.category === 'Suspenders' },
  ] as CeremoniaBlock[],
};
