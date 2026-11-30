/**
 * Spanish product texts from Dan John's Italian Shopify descriptions.
 * Fixed patterns (composition, fit, model size) are translated by rule;
 * free-text sentences come from data/translations-es.json (Italian → Spanish).
 */

export interface ProductTexts {
  description: string | null;
  composition: string | null;
  fit: string | null;
  /** Italian lines with no translation yet (description is left empty if any are missing). */
  missing: string[];
}

const FIBRES: Record<string, string> = {
  'cotone': 'algodón', 'cotonee': 'algodón', 'cotone mercerizzato': 'algodón mercerizado',
  'viscosa': 'viscosa', 'poliestere': 'poliéster', 'poliestere riciclato': 'poliéster reciclado',
  'elastane': 'elastano', 'elastan': 'elastano', 'elastene': 'elastano', 'spandex': 'elastano', 'elastico': 'elástico',
  'lino': 'lino', 'lana': 'lana', 'poliamide': 'poliamida', 'poliammide': 'poliamida', 'nylon': 'nailon',
  'acrilico': 'acrílico', 'modal': 'modal', 'lyocell': 'lyocell', 'tencel': 'lyocell', 'tencell': 'lyocell',
  'rayon': 'rayón', 'bamboo': 'bambú', 'pelle': 'piel', 'vera pelle': 'piel genuina', 'ecopelle': 'piel sintética',
  'pelle rigenerata': 'piel regenerada', 'suede': 'ante', 'poliuretano': 'poliuretano', 'poliuretani': 'poliuretano',
  'gomma': 'caucho', 'rubber': 'caucho', 'ottone': 'latón', 'policarbonato': 'policarbonato',
  'polypropylene': 'polipropileno', 'stone': 'piedra',
  'altre fibre': 'otras fibras', 'altri': 'otras fibras', 'altro': 'otras fibras', 'altri tessuti': 'otras fibras',
};

const PARTS: Record<string, string> = {
  'esterna': 'Exterior', 'esterno': 'Exterior', 'interna': 'Interior', 'interno': 'Interior', 'fodera': 'Forro',
  'sciarpa': 'Bufanda', 'cappello beanie': 'Gorro', 'cappello': 'Gorro', 'manica': 'Mangas', 'maniche': 'Mangas',
};

const FIBRE_LINE = /^(\d{1,3}(?:[.,]\d+)?)\s*%\s*([a-zàèéìòù\s-]+?)\.?$/i;
const FIT_LINE = /^(slim|regular|relaxed|comfort|volume|oversize|skinny|tailored)\s*fit\.?$/i;
const MODEL_SIZE = /modell[oa] (?:è|e) alt[oa] (\d{3}) ?cm e indossa (?:una |la )?taglia (\w+)/i;

export const normLine = (s: string) => s.replace(/\s+/g, ' ').trim();

const titleFit = (w: string) => `${w.charAt(0).toUpperCase()}${w.slice(1).toLowerCase()} fit`;

export function describe(body: string, dict: Record<string, string>): ProductTexts {
  const free: string[] = [];
  const missing: string[] = [];
  const groups: Array<{ label: string | null; fibres: string[] }> = [];
  let fit: string | null = null;
  let modelSize: string | null = null;

  for (const raw of body.split('\n')) {
    const line = normLine(raw);
    if (!line) continue;
    const low = line.toLowerCase();

    if (low.startsWith('composizione')) {
      const m = /^composizione\s*([^:]*):?\s*(.*)$/i.exec(line)!;
      const part = m[1].trim().toLowerCase();
      groups.push({ label: part ? PARTS[part] ?? part.charAt(0).toUpperCase() + part.slice(1) : null, fibres: [] });
      if (m[2]) for (const f of m[2].split(/,\s*/)) pushFibre(f);
      continue;
    }
    if (FIBRE_LINE.test(line)) { if (!groups.length) groups.push({ label: null, fibres: [] }); pushFibre(line); continue; }
    const fitM = FIT_LINE.exec(line);
    if (fitM) { fit = titleFit(fitM[1]); continue; }
    if (low.startsWith('scopri')) continue;   // "Scopri il pantalone coordinato": refers to Dan John's own store
    const ms = MODEL_SIZE.exec(line);
    if (ms) { modelSize = `El modelo mide ${ms[1]} cm y lleva la talla ${ms[2]}.`; continue; }

    const fitIn = /\b(slim|regular|relaxed|comfort|volume|oversize)\s*fit\b/i.exec(line)
      ?? /vestibilit[àa]\s+(?:regular\s+)?(slim|regular|relaxed)\b/i.exec(line);
    if (fitIn && !fit) fit = titleFit(fitIn[1]);
    // An empty translation means "drop this line" (e.g. links to Dan John's own stores).
    if (Object.prototype.hasOwnProperty.call(dict, line)) { if (dict[line]) free.push(dict[line]); }
    else missing.push(line);
  }

  function pushFibre(text: string) {
    const m = FIBRE_LINE.exec(normLine(text));
    if (!m) return;
    const word = m[2].trim().toLowerCase();
    groups[groups.length - 1].fibres.push(`${m[1].replace(',', '.')}% ${FIBRES[word] ?? word}`);
  }

  const composition = groups.filter(g => g.fibres.length)
    .map(g => (g.label ? `${g.label}: ` : '') + g.fibres.join(', ')).join(' · ') || null;
  const description = missing.length ? null : [...free, ...(modelSize ? [modelSize] : [])].join('\n') || null;
  return { description, composition: composition ? `Composición: ${composition}.` : null, fit, missing };
}
