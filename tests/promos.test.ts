import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyShirtPromo, collectionPromo, promoFor } from '../src/config/promos';

const shirt = (price: number, qty = 1) => ({ category: 'Shirt', price, qty });

test('3 x $119: no discount below 3 shirts, with a nudge', () => {
  assert.deepEqual(applyShirtPromo([shirt(59.99)]), { units: 1, sets: 0, discount: 0, hint: 'Añade 2 camisas más por solo $59.01 más · 3 x $119' });
  assert.equal(applyShirtPromo([shirt(49.99, 2)]).hint, 'Añade 1 camisa más por solo $19.02 más · 3 x $119');
  assert.equal(applyShirtPromo([shirt(69.99, 2)]).hint, 'Añade 1 camisa más y llévate las 3 por $119');
});

test('3 x $119: every 3 shirts cost $119; other items and extra shirts are untouched', () => {
  const r = applyShirtPromo([shirt(59.99, 2), shirt(54.99), { category: 'Trousers', price: 79.99, qty: 1 }]);
  assert.deepEqual(r, { units: 3, sets: 1, discount: 55.97, hint: null });
  const r4 = applyShirtPromo([shirt(69.99), shirt(59.99, 3)]);
  assert.equal(r4.sets, 1);
  assert.equal(r4.discount, 70.97, 'the 3 most expensive go in the set');
  assert.match(r4.hint!, /Añade 2 camisas más por solo \$59\.01 más/);
  assert.equal(applyShirtPromo([shirt(35, 3)]).discount, 0, 'never more expensive than buying them separately');
});

test('promo shows on shirts and the Camisas collection only', () => {
  assert.ok(promoFor('Shirt'));
  assert.equal(promoFor('Polo'), null);
  assert.equal(collectionPromo('camisas')?.label, '3 x $119');
  assert.equal(collectionPromo('polos'), null);
});
