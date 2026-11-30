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
