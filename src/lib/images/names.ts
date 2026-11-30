/**
 * Spanish product names from Dan John's Italian titles.
 * "Giacca stretch armaturata blu" → template "Giacca stretch armaturata {c}"
 * → data/titles-es.json gives "Saco elástico texturizado {c}" (m) → the
 * product's own colour is inserted in Spanish with the right agreement:
 * "Saco elástico texturizado azul" / "Camisa piqué blanca slim".
 */
import { colorPhrase } from '../naming';

export interface TitleEntry { es: string; g: 'm' | 'f'; pl?: boolean }

const BASES = new Set(`bianco nero blu navy celeste azzurro grigio antracite beige panna sabbia corda cammello tabacco fango
marrone moro verde salvia oliva militare ghiaccio royal avion avio bordeaux bordò bordo rosso rosa giallo senape arancio
arancione viola lilla turchese oro argento tortora taupe ecru écru crema cielo perla biscotto mastice ruggine cognac cuoio
mattone petrolio indaco denim melanzana lavanda menta corallo prugna kaki khaki castagna caffè cioccolato ottanio jeans
multicolor multicolore rame fumo piombo carbone sughero bluette nocciola vinaccia fucsia malva pesca cipria acqua lime
smeraldo bottiglia latte avorio naturale mandorla camoscio terra siena chambray cachi grafite ardesia argilla zafferano
burro ocra miele cream green tan`.split(/\s+/).filter(Boolean));
const MODIFIERS = new Set(['chiaro', 'scuro', 'medio', 'melange', 'mélange', 'intenso', 'notte', 'polvere', 'white']);
const PHRASES = new Set(['testa di moro', 'off white', 'carta da zucchero', 'light green', 'light blue', 'dark blue', 'blu notte', 'denim scuro', 'denim chiaro']);
const SUFFIXES = new Set(['slim', 'regular', 'relaxed', 'volume', 'dnj', 'fit']);

const clean = (w: string) => w.toLowerCase().replace(/^["“”'(]+|["“”'),.]+$/g, '');
/** bianca/bianchi/bianche → bianco, verdi → verde, scura → scuro */
function isColourWord(w: string, set: Set<string>): boolean {
  const c = clean(w);
  if (set.has(c)) return true;
  const stem = c.slice(0, -1);
  return c.length > 3 && ['o', 'e', 'a'].some(v => set.has(stem + v))
    || (c.endsWith('chi') || c.endsWith('che')) && set.has(c.slice(0, -2) + 'o')   // bianchi → bianco
    || (c.endsWith('gi') || c.endsWith('gie')) && set.has(c.replace(/gie?$/, 'gio')); // grigi → grigio
}

function isColourPhrase(words: string[]): boolean {
  if (!words.length) return false;
  const lower = words.map(clean).join(' ');
  if (PHRASES.has(lower)) return true;
  if (!isColourWord(words[0], BASES)) return false;
  return words.slice(1).every(w => isColourWord(w, MODIFIERS) || isColourWord(w, BASES));
}

export const normTitle = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Replace the colour at the end of a title (before slim / "Volume" / DNJ) with {c}. */
export function titleTemplate(title: string): string {
  const tokens = normTitle(title).split(' ');
  let end = tokens.length;
  while (end > 1 && SUFFIXES.has(clean(tokens[end - 1]))) end--;
  for (const len of [3, 2, 1]) {
    if (end - len < 1) continue;
    if (isColourPhrase(tokens.slice(end - len, end))) {
      return [...tokens.slice(0, end - len), '{c}', ...tokens.slice(end)].join(' ');
    }
  }
  return normTitle(title);
}

/** Spanish name, or null when the title's template has no translation yet. */
export function spanishName(title: string, rawColor: string, dict: Record<string, TitleEntry>): { name: string | null; template: string } {
  const template = titleTemplate(title);
  const entry = dict[template];
  if (!entry) return { name: null, template };
  const name = entry.es.includes('{c}') ? entry.es.replace('{c}', colorPhrase(rawColor, entry.g, !!entry.pl)) : entry.es;
  return { name: name.charAt(0).toUpperCase() + name.slice(1), template };
}
