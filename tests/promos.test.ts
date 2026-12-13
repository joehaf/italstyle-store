import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOGO_PROMO, TROUSER_PROMO, applyBogo, applyBundles, applyShirtPromo, bogoOn, collectionPromo, promoFor } from '../src/config/promos';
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

const item = (price: number, qty = 1, onSale = false) => ({ category: 'Trousers', price, qty, onSale });
/** The 50% offer is switched off on the site; run its tests with it on. */
const withBogo = (fn: () => void) => () => {
  const P = BOGO_PROMO as { active: boolean };
  const was = P.active;
  P.active = true;
  try { fn(); } finally { P.active = was; }
};

test('2nd item at 50% is switched off', () => {
  assert.equal(bogoOn(), false);
  assert.deepEqual(applyBogo([item(100), item(60)]), { pairs: 0, discount: 0, hint: null });
});

test('2nd item at 50%: the cheaper of each pair of full-price items', withBogo(() => {
  assert.deepEqual(applyBogo([item(100)]), { pairs: 0, discount: 0, hint: 'Añade otro artículo a precio regular y el de menor precio va al 50% · 2.º artículo al 50%' });
  assert.deepEqual(applyBogo([item(100), item(60)]), { pairs: 1, discount: 30, hint: null });
  assert.deepEqual(applyBogo([item(79.99, 2)]), { pairs: 1, discount: 40, hint: null }, 'rounded to cents');
  // 4 items: pairs are made most expensive first (200+150, 100+50): 75 + 25 off
  assert.equal(applyBogo([item(50), item(200), item(100), item(150)]).discount, 100);
  const three = applyBogo([item(200), item(100), item(80)]);
  assert.equal(three.discount, 50, 'the third item is not discounted');
  assert.ok(three.hint);
}));

test('2nd item at 50%: sale items and shirts in 3 x $119.99 sets never count', withBogo(() => {
  assert.deepEqual(applyBogo([item(100), item(60, 1, true)]).pairs, 0, 'one full-price + one sale item: no discount');
  assert.equal(applyBogo([item(100, 2, true)]).discount, 0);
  assert.equal(applyBogo([item(100), item(60, 1, true), item(80)]).discount, 40, 'sale item skipped, the two full-price ones pair');
  assert.equal(applyBogo([shirt(59.99, 3), item(100)]).pairs, 0, '3 shirts are in the set');
  assert.equal(applyBogo([shirt(59.99, 4), item(100)]).discount, 30, 'the 4th shirt pairs with the trousers');
  assert.equal(applyBogo([shirt(59.99, 2)]).discount, 30, '2 shirts (no set) pair with each other');
}));

test('2nd item at 50%: optional dates (Panamá time)', withBogo(() => {
  const P = BOGO_PROMO as { startsOn: string | null; endsOn: string | null };
  const saved = [P.startsOn, P.endsOn];
  try {
    P.startsOn = '2026-12-10'; P.endsOn = '2026-12-31';
    assert.equal(bogoOn(Date.parse('2026-12-10T04:59:00Z')), false, '11:59 pm on the 9th in Panamá');
    assert.equal(bogoOn(Date.parse('2026-12-10T05:00:00Z')), true);
    assert.equal(bogoOn(Date.parse('2027-01-01T04:59:00Z')), true, 'last day included');
    assert.equal(bogoOn(Date.parse('2027-01-01T05:00:00Z')), false);
    assert.equal(applyBogo([item(100), item(60)], Date.parse('2027-02-01T12:00:00Z')).discount, 0);
  } finally { [P.startsOn, P.endsOn] = saved; }
}));

const chino = (price = 59.99, qty = 1) => ({ category: 'Trousers', styleCode: 'CPEP01-2600', price, qty });

test('2 x $99 on the CPEP01-2600 chinos, any colour', () => {
  assert.equal(promoFor('Trousers', 'CPEP01-2600'), TROUSER_PROMO);
  assert.equal(promoFor('Trousers', 'XUTP02-5035'), null, 'other trousers are not in the promotion');
  assert.equal(collectionPromo('pantalones'), null, 'one model only: no label on the whole Pantalones collection');
  assert.deepEqual(applyBundles([chino()]).results.map(r => [r.discount, r.hint]), [[0, 'Añade 1 pantalón chino más por solo $39.01 más · 2 x $99']]);
  const two = applyBundles([chino(), chino()]);
  assert.equal(two.discount, 20.98);
  assert.deepEqual(two.results.map(r => [r.promo.label, r.sets, r.hint]), [['2 x $99', 1, null]]);
  assert.equal(applyBundles([chino(59.99, 3)]).discount, 20.98, 'the 3rd one is at full price');
  // Both bundles at once: 3 shirts + 2 chinos
  const both = applyBundles([chino(59.99, 2), shirt(59.99, 3), { category: 'Trousers', styleCode: 'XUTP02-5035', price: 89.99, qty: 1 }]);
  assert.equal(both.discount, 80.96, '2 x $99 (20.98) + 3 x $119.99 (59.98)');
  assert.deepEqual(both.results.map(r => r.promo.label), ['2 x $99', '3 x $119.99']);
});

test('welcome pop-up announces free delivery; the chinos deal shows as a badge on their cards', async () => {
  const { WELCOME_POPUP } = await import('../src/config/promos');
  assert.match(WELCOME_POPUP?.title ?? '', /Envío gratis/);
  assert.match(WELCOME_POPUP?.text ?? '', /Ciudad de Panamá/);
  assert.equal(promoFor('Trousers', 'CPEP01-2600')?.cardBadge, true);
  assert.ok(!promoFor('Shirt', 'XUOC57-1120')?.cardBadge, 'shirts keep their usual badges');
});
