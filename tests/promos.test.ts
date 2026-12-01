import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyShirtPromo, collectionPromo, promoFor } from '../src/config/promos';
import { itbmsOf } from '../src/config/store';

const shirt = (price: number, qty = 1) => ({ category: 'Shirt', price, qty });

test('3 x $119.99: no discount below 3 shirts, with a nudge', () => {
  assert.deepEqual(applyShirtPromo([shirt(59.99)]), { units: 1, sets: 0, discount: 0, hint: 'Añade 2 camisas más por solo $60.00 más · 3 x $119.99' });
  assert.equal(applyShirtPromo([shirt(49.99, 2)]).hint, 'Añade 1 camisa más por solo $20.01 más · 3 x $119.99');
  assert.equal(applyShirtPromo([shirt(69.99, 2)]).hint, 'Añade 1 camisa más y llévate las 3 por $119.99');
});

test('3 x $119.99: every 3 shirts cost $119.99; other items and extra shirts are untouched', () => {
  const r = applyShirtPromo([shirt(59.99, 2), shirt(54.99), { category: 'Trousers', price: 79.99, qty: 1 }]);
  assert.deepEqual(r, { units: 3, sets: 1, discount: 54.98, hint: null });
  const r4 = applyShirtPromo([shirt(69.99), shirt(59.99, 3)]);
  assert.equal(r4.sets, 1);
  assert.equal(r4.discount, 69.98, 'the 3 most expensive go in the set');
  assert.match(r4.hint!, /Añade 2 camisas más por solo \$60\.00 más/);
  assert.equal(applyShirtPromo([shirt(35, 3)]).discount, 0, 'never more expensive than buying them separately');
});

test('promo shows on shirts and the Camisas collection only', () => {
  assert.ok(promoFor('Shirt'));
  assert.equal(promoFor('Polo'), null);
  assert.equal(collectionPromo('camisas')?.label, '3 x $119.99');
  assert.equal(collectionPromo('polos'), null);
});

test('ITBMS is 7% on top, rounded to cents', () => {
  assert.equal(itbmsOf(119.99), 8.4);
  assert.equal(itbmsOf(54.99), 3.85);
  assert.equal(itbmsOf(0), 0);
});
