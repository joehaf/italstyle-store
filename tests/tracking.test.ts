import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GTM_ID, adsConversionArgs, pushPurchaseOnce } from '../src/lib/tracking';

test('Tag Manager purchase: GA4 ecommerce shape, cleared first, once per order', () => {
  assert.equal(GTM_ID, 'GTM-PQBPGQK3');
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  const dl: unknown[] = [];
  const order = { id: 'abc', total: 128.39, tax: 8.4, shipping: 0, items: [{ sku: 'CONC11-1101', name: 'Camisa blanca', price: 54.99, qty: 3, size: '40', category: 'Shirt' }] };
  assert.equal(pushPurchaseOnce(order, dl, store), true);
  assert.deepEqual(dl, [
    { ecommerce: null },
    { event: 'purchase', ecommerce: { transaction_id: 'abc', value: 128.39, tax: 8.4, shipping: 0, currency: 'USD',
      items: [{ item_id: 'CONC11-1101', item_name: 'Camisa blanca', price: 54.99, quantity: 3, item_variant: '40', item_category: 'Shirt' }] } },
  ]);
  assert.equal(pushPurchaseOnce(order, dl, store), false, 'a reload does not count it again');
  assert.equal(dl.length, 2);
  assert.equal(pushPurchaseOnce({ ...order, id: 'def' }, dl, store), true, 'another order does');
});

test('Google Ads Purchase conversion: send_to with the account ID and label, real value and order id', () => {
  assert.deepEqual(adsConversionArgs({ id: 'abc', total: 128.39 }),
    ['event', 'conversion', { send_to: 'AW-18607926575/mQq4CIajtcMdEK_a-ahF', value: 128.39, currency: 'USD', transaction_id: 'abc' }]);
});
