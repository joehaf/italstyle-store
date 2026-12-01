import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe } from '../src/lib/images/describe';

test('composition, fit and model size are translated by rule; free text via dictionary', () => {
  const body = 'T-shirt a maniche corte con doppi profili.\nSlim fit.\nComposizione:\n100% cotone';
  const t = describe(body, { 'T-shirt a maniche corte con doppi profili.': 'Camiseta de manga corta con doble ribete.' });
  assert.deepEqual(t, { description: 'Camiseta de manga corta con doble ribete.', composition: 'Composición: 100% algodón.', fit: 'Slim fit', missing: [] });
});

test('multi-part composition, model size, "Scopri" dropped', () => {
  const body = 'Giacca in lana.\nModello: "Condotti", slim fit, drop 7\nIl modello è alto 186 cm e indossa una taglia 50.\nScopri il pantalone coordinato.\nComposizione esterna:\n70% lana\n30% poliestere\nComposizione interna: 100% viscosa';
  const t = describe(body, { 'Giacca in lana.': 'Saco de lana.', 'Modello: "Condotti", slim fit, drop 7': 'Modelo: "Condotti", slim fit, drop 7' });
  assert.equal(t.description, 'Saco de lana.\nModelo: "Condotti", slim fit, drop 7\nEl modelo mide 186 cm y lleva la talla 50.');
  assert.equal(t.composition, 'Composición: Exterior: 70% lana, 30% poliéster · Interior: 100% viscosa.');
  assert.equal(t.fit, 'Slim fit');
});

test('an untranslated sentence leaves the description empty and is reported', () => {
  const t = describe('Camicia in lino.\nComposizione: 100% lino', {});
  assert.equal(t.description, null);
  assert.equal(t.composition, 'Composición: 100% lino.');
  assert.deepEqual(t.missing, ['Camicia in lino.']);
});

test('"vestibilità slim" in a sentence also sets fit', () => {
  const t = describe('Camicia a righe, vestibilità slim, collo francese.', { 'Camicia a righe, vestibilità slim, collo francese.': 'Camisa a rayas, corte slim, cuello francés.' });
  assert.equal(t.fit, 'Slim fit');
});

import { spanishName, titleTemplate } from '../src/lib/images/names';
import { STYLE_ALIASES, canonicalStyle } from '../src/config/sync';

test('title templates: colour at the end (any gender/plural, before slim/Volume/DNJ) becomes {c}', () => {
  assert.equal(titleTemplate('Giacca stretch armaturata blu'), 'Giacca stretch armaturata {c}');
  assert.equal(titleTemplate('Camicia piquet bianca slim'), 'Camicia piquet {c} slim');
  assert.equal(titleTemplate('Overshirt misto lino bianca "Volume"'), 'Overshirt misto lino {c} "Volume"');
  assert.equal(titleTemplate('Pantaloni gessati grigi'), 'Pantaloni gessati {c}');
  assert.equal(titleTemplate('Scarpe derby suede testa di moro'), 'Scarpe derby suede {c}');
  assert.equal(titleTemplate('Maglia girocollo treccia celeste DNJ'), 'Maglia girocollo treccia {c} DNJ');
});

test('Spanish name uses the product colour with the right agreement', () => {
  const dict = { 'Camicia piquet {c} slim': { es: 'Camisa piqué {c} slim', g: 'f' as const }, 'Pantaloni gessati {c}': { es: 'Pantalón a rayas diplomáticas {c}', g: 'm' as const } };
  assert.equal(spanishName('Camicia piquet bianca slim', 'Bianco', dict).name, 'Camisa piqué blanca slim');
  assert.equal(spanishName('Pantaloni gessati grigi', 'Grigio', dict).name, 'Pantalón a rayas diplomáticas gris');
  assert.equal(spanishName('Giacca nuova blu', 'Blu', dict).name, null);
});

test('style aliases merge codes into one product', () => {
  assert.equal(canonicalStyle('CONG80-R300'), 'CONG86-R330');
  assert.equal(canonicalStyle('conp12-r330'), 'CONP12-R300');
  assert.equal(canonicalStyle('XUTG26-5035'), 'XUTG26-5035');
  assert.ok(Object.values(STYLE_ALIASES).every(v => !STYLE_ALIASES[v]), 'no chains');
});

test('CONG50 black gets the blue one\'s name with its own colour', async () => {
  const { readFileSync } = await import('node:fs');
  const { spanishName } = await import('../src/lib/images/names');
  const titles = JSON.parse(readFileSync(new URL('../data/titles-es.json', import.meta.url), 'utf8'));
  const blue = spanishName('Giacca doppiopetto blu', 'Blu', titles).name;
  const black = spanishName('Giacca doppiopetto nera', 'NERO', titles).name;
  assert.ok(blue && black);
  assert.equal(black!.replace(/negr\w+/i, 'X'), blue!.replace(/azul\w*/i, 'X'));
});

test('Dan John Spanish fallback: Spain words → Panama, agreement kept, cross-sell lines dropped', async () => {
  const { toPanama, djDescription } = await import('../src/lib/images/dj-es');
  assert.equal(toPanama('Americana elástica texturizada azul'), 'Saco elástico texturizado azul');
  assert.equal(toPanama('Americana cruzada con solapa de pico negra'), 'Saco cruzado con solapa de pico negro');
  assert.equal(toPanama('Jersey de cuello redondo beis'), 'Suéter de cuello redondo beige');
  assert.equal(toPanama('Bañador estampado geométrico azul'), 'Traje de baño estampado geométrico azul');
  assert.equal(toPanama('Pantalón de jersey técnico negro'), 'Pantalón de jersey técnico negro', 'jersey the fabric stays');
  const d = djDescription('Americana de lino.\nDescubra el pantalón a juego.\nComposición:\n98 % algodón\n2 % elastano');
  assert.deepEqual(d, { description: 'Saco de lino.', composition: '98% algodón, 2% elastano' });
});
