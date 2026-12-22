import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GTM_ID, adsConversionArgs, ecommerceParams, enhancedUserData, gaItem, listParams, normalizePhone, pushPurchaseOnce, whatsappLocation } from '../src/lib/tracking';
import { returnPolicyJsonLd, shippingCost, shippingDetailsJsonLd } from '../src/config/seo';

test('Tag Manager purchase: GA4 ecommerce shape, order number as transaction_id, cleared first, once per order', () => {
  assert.equal(GTM_ID, 'GTM-PQBPGQK3');
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  const dl: unknown[] = [];
  const order = { id: 'abc', transactionId: 'DJ-1001', total: 128.39, tax: 8.4, shipping: 0, items: [{ sku: 'CONC11-1101', name: 'Camisa blanca', price: 54.99, qty: 3, size: '40', category: 'Shirt' }] };
  assert.equal(pushPurchaseOnce(order, dl, store), true);
  assert.deepEqual(dl, [
    { ecommerce: null },
    { event: 'purchase', ecommerce: { transaction_id: 'DJ-1001', value: 128.39, tax: 8.4, shipping: 0, currency: 'USD',
      items: [{ item_id: 'CONC11-1101', item_name: 'Camisa blanca', price: 54.99, quantity: 3, item_variant: '40', item_category: 'Shirt' }] } },
  ]);
  assert.equal(pushPurchaseOnce(order, dl, store), false, 'a reload does not count it again');
  assert.equal(dl.length, 2);
  assert.equal(pushPurchaseOnce({ ...order, id: 'def', transactionId: 'DJ-1002' }, dl, store), true, 'another order does');
});

test('funnel events: the same item format as purchase (SKU, size as variant), USD, value = Σ price × qty', () => {
  const shirt = { sku: 'CONC11-1101', name: 'Camisa blanca', price: 54.99, category: 'Shirt' };
  assert.deepEqual(gaItem(shirt), { item_id: 'CONC11-1101', item_name: 'Camisa blanca', price: 54.99, quantity: 1, item_category: 'Shirt' }, 'no size yet: no variant');
  const add = ecommerceParams([gaItem({ ...shirt, size: '40', qty: 3 })], { shipping_tier: 'domicilio' });
  assert.deepEqual(add, { currency: 'USD', value: 164.97, shipping_tier: 'domicilio',
    items: [{ item_id: 'CONC11-1101', item_name: 'Camisa blanca', price: 54.99, quantity: 3, item_variant: '40', item_category: 'Shirt' }] });
  const l = { id: 'camisas', name: 'Camisas' };
  assert.deepEqual(listParams([gaItem(shirt, { ...l, index: 0 })], l), { item_list_id: 'camisas', item_list_name: 'Camisas',
    items: [{ item_id: 'CONC11-1101', item_name: 'Camisa blanca', price: 54.99, quantity: 1, item_category: 'Shirt', item_list_id: 'camisas', item_list_name: 'Camisas', index: 0 }] });
});

test('whatsapp_click location: the marked region first, else the page', () => {
  assert.equal(whatsappLocation('/producto/x', 'footer'), 'footer');
  assert.equal(whatsappLocation('/producto/camisa-blanca', null), 'product_page');
  assert.equal(whatsappLocation('/ayuda/envios'), 'help_page');
  assert.equal(whatsappLocation('/'), 'home');
  assert.equal(whatsappLocation('/pedido/abc'), 'order_page');
  assert.equal(whatsappLocation('/favoritos'), 'other');
});

test('Google Ads Purchase conversion: send_to with the account ID and label, real value and the order number', () => {
  assert.deepEqual(adsConversionArgs({ transactionId: 'DJ-1001', total: 128.39 }),
    ['event', 'conversion', { send_to: 'AW-18607926575/mQq4CIajtcMdEK_a-ahF', value: 128.39, currency: 'USD', transaction_id: 'DJ-1001' }]);
});

test('Enhanced Conversions: email trimmed and lowercased, phone in E.164 (+507)', () => {
  assert.deepEqual(enhancedUserData('  Ana.Perez@Correo.COM ', '6123-4567'), { email: 'ana.perez@correo.com', phone_number: '+50761234567' });
  assert.equal(normalizePhone('+507 6123 4567'), '+50761234567');
  assert.equal(normalizePhone('507-6123-4567'), '+50761234567');
  assert.equal(normalizePhone('223-4567'), '+5072234567', 'landline, 7 digits');
  assert.equal(normalizePhone('+1 (305) 555-0100'), '+13055550100');
  assert.equal(normalizePhone('123'), null);
  assert.deepEqual(enhancedUserData('no-es-correo', '6123-4567'), { phone_number: '+50761234567' });
  assert.equal(enhancedUserData('', ''), null);
});

test('structured data: free delivery on every order; returns 15-day exchange, none for hygiene items', () => {
  assert.equal(shippingCost(10), 5);
  assert.equal(shippingCost(149.99), 5);
  assert.equal(shippingCost(150), 0);
  assert.deepEqual(shippingDetailsJsonLd(54.99), {
    '@type': 'OfferShippingDetails',
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'PA' },
    shippingRate: { '@type': 'MonetaryAmount', value: '5.00', currency: 'USD' },
  });
  assert.deepEqual(returnPolicyJsonLd('Shirt'), {
    '@type': 'MerchantReturnPolicy', applicableCountry: 'PA',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 15,
    returnFees: 'https://schema.org/FreeReturn', returnMethod: 'https://schema.org/ReturnInStore', refundType: 'https://schema.org/ExchangeRefund',
  });
  for (const c of ['Swimwear', 'Swimsuit', 'Underwear', 'Socks']) {
    assert.equal(returnPolicyJsonLd(c).returnPolicyCategory, 'https://schema.org/MerchantReturnNotPermitted');
  }
});
