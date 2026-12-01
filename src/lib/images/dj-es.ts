/**
 * Dan John's own Spanish texts (data/danjohn-es.json, from their Shopify
 * translations export) are written for Spain. Used as a fallback when our
 * Panamanian name/description can't be built, after swapping Spain-only
 * words for the ones used in Panama.
 */
export interface DjEs { t: string; d?: string }

const PREP = new Set(['de', 'del', 'con', 'en', 'a', 'y', 'para', 'sin', 'por', '«', '"']);
const FEM_COLOURS: Record<string, string> = {
  negra: 'negro', blanca: 'blanco', roja: 'rojo', amarilla: 'amarillo', morada: 'morado', dorada: 'dorado',
  plateada: 'plateado', oscura: 'oscuro', clara: 'claro', rosada: 'rosado',
};

/** elástica → elástico, texturizadas → texturizados (adjectives only; nouns like "mezcla" don't follow the head). */
const masc = (w: string) => w.replace(/a(s?)$/, 'o$1');

/** "Americana elástica texturizada azul" → "Saco elástico texturizado azul" (head noun swap with agreement). */
function swapHead(text: string, from: RegExp, to: string, feminineToMasculine: boolean): string {
  const words = text.split(' ');
  if (!from.test(words[0])) return text;
  const plural = /s$/i.test(words[0]);
  words[0] = plural ? `${to}s` : to;
  if (feminineToMasculine) {
    for (let i = 1; i < words.length && !PREP.has(words[i].toLowerCase()); i++) {
      if (/[a-záéíóú]{3,}as?$/i.test(words[i]) && !/ista$/i.test(words[i])) words[i] = masc(words[i]);
    }
    const last = words.length - 1;
    const lw = words[last].toLowerCase();
    if (FEM_COLOURS[lw]) words[last] = FEM_COLOURS[lw];
  }
  return words.join(' ');
}

/** One line of Spain Spanish → Panamanian product Spanish. */
export function toPanama(line: string): string {
  let s = line.trim().replace(/«/g, '“').replace(/»/g, '”');
  s = swapHead(s, /^americanas?$/i, 'Saco', true);
  s = swapHead(s, /^jerseys?$/i, 'Suéter', false);
  s = swapHead(s, /^bañador(es)?$/i, 'Traje de baño', false);
  s = s.replace(/\bcazadora(s?)\b/gi, (_m, pl) => `chaqueta${pl}`).replace(/^chaqueta/, 'Chaqueta');
  s = s.replace(/\bbeis\b/gi, 'beige');
  s = s.replace(/\bvaqueros\b/gi, 'jeans').replace(/\bpantalón vaquero\b/gi, 'jean');
  return s;
}

/** Dan John's Spanish description → { description, composition }, Panama words, no "Descubra…" cross-sell lines. */
export function djDescription(d: string): { description: string | null; composition: string | null } {
  const lines = d.split('\n').map(l => l.trim()).filter(Boolean);
  const ci = lines.findIndex(l => /^composici[oó]n/i.test(l));
  const body = (ci >= 0 ? lines.slice(0, ci) : lines).filter(l => !/^descubr/i.test(l)).map(toPanama);
  const comp = ci >= 0 ? lines.slice(ci + 1).filter(l => /%/.test(l)).map(l => l.replace(/\s*%\s*/, '% ')) : [];
  return { description: body.length ? body.join('\n') : null, composition: comp.length ? comp.join(', ') : null };
}
