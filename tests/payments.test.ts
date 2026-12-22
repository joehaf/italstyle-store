import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { createPaymentLink, getTransaction, orderNumberIn, pfConfig, toHex, txPaysOrder } from '../src/lib/payments/paguelofacil';
import { priceCart, validateCustomer } from '../src/lib/checkout';
import { buildCatalog, type CatalogRows } from '../src/lib/catalog';
import { BARRIOS, deliveryAddress, deliveryAreasText } from '../src/config/barrios';

const cfg = pfConfig({ PAGUELOFACIL_CCLW: 'CCLW123', PAGUELOFACIL_ACCESS_TOKEN: 'TOKEN' })!;

test('config: sandbox by default, production only when asked, nothing without credentials', () => {
  assert.equal(cfg.env, 'sandbox');
  assert.match(cfg.linkUrl, /sandbox\.paguelofacil\.com\/LinkDeamon\.cfm$/);
  const prod = pfConfig({ PAGUELOFACIL_CCLW: 'a', PAGUELOFACIL_ACCESS_TOKEN: 'b', PAGUELOFACIL_ENV: 'production' })!;
  assert.equal(prod.linkUrl, 'https://secure.paguelofacil.com/LinkDeamon.cfm');
  assert.equal(prod.apiUrl, 'https://admin.paguelofacil.com');
  assert.equal(pfConfig({ PAGUELOFACIL_CCLW: 'a' }), null);
});

test('payment link: amount, description, hex RETURN_URL, order id; errors surface', async () => {
  let sent = '';
  const ok = (async (_url: string, init: RequestInit) => {
    sent = String(init.body);
    return new Response(JSON.stringify({ success: true, data: { url: 'https://checkout.paguelofacil.com?code=LK-1', code: 'LK-1' } }));
  }) as unknown as typeof fetch;
  const r = await createPaymentLink(cfg, { amount: 119, description: 'Pedido DJ-1001', returnUrl: 'https://x.pa/pedido/abc', orderId: 'abc' }, ok);
  assert.deepEqual(r, { url: 'https://checkout.paguelofacil.com?code=LK-1', code: 'LK-1' });
  const p = new URLSearchParams(sent);
  assert.equal(p.get('CCLW'), 'CCLW123');
  assert.equal(p.get('CMTN'), '119.00');
  assert.equal(p.get('CDSC'), 'Pedido DJ-1001');
  assert.equal(Buffer.from(p.get('RETURN_URL')!, 'hex').toString(), 'https://x.pa/pedido/abc');
  assert.equal(p.get('PARM_1'), 'abc');
  assert.equal(toHex('A/'), '412F');

  const bad = (async () => new Response(JSON.stringify({ success: false, headerStatus: { code: 615, description: 'INVALID SERVICE GATEWAY OR DATA GATEWAY' } }))) as unknown as typeof fetch;
  await assert.rejects(createPaymentLink(cfg, { amount: 5, description: 'x', returnUrl: 'https://x', orderId: 'a' }, bad), /615/);
});

test('transaction lookup: raw token header, codOper filter, list or single record', async () => {
  let url = '', auth = '';
  const f = (async (u: URL, init: RequestInit) => {
    url = String(u); auth = (init.headers as Record<string, string>).Authorization;
    return new Response(JSON.stringify({ success: true, data: [{ codOper: 'X-1', status: 1, totalPay: '119.00' }] }));
  }) as unknown as typeof fetch;
  const tx = await getTransaction(cfg, 'X-1', f);
  assert.equal(auth, 'TOKEN');
  assert.match(decodeURIComponent(url), /MerchantTransactions\?filter=codOper::X-1$/);
  assert.equal(tx?.totalPay, '119.00');
});

test('only an approved, money-moving payment of the exact amount and order counts', () => {
  const order = { number: 1001, total: 119 };
  const tx = { status: 1, operationType: 'AUTH_CAPTURE', totalPay: '119.00', description: 'Dan John Panamá · Pedido DJ-1001' };
  assert.equal(txPaysOrder(tx, order).ok, true);
  assert.equal(txPaysOrder({ ...tx, status: 0 }, order).ok, false);
  assert.equal(txPaysOrder({ ...tx, operationType: 'AUTH' }, order).ok, false, 'pre-authorisation only');
  assert.equal(txPaysOrder({ ...tx, operationType: 'REVERSE' }, order).ok, false);
  assert.equal(txPaysOrder({ ...tx, totalPay: '1.00' }, order).ok, false, 'wrong amount');
  assert.equal(txPaysOrder({ ...tx, description: 'Pedido DJ-1002' }, order).ok, false, 'another order');
  assert.equal(orderNumberIn('Dan John Panamá · Pedido DJ-1001'), 1001);
});

const rows = (): CatalogRows => {
  const p = (id: string, category: string) => ({ id, style_code: id.toUpperCase(), color: 'Bianco', category, slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status: 'published', featured: false });
  const v = (product_id: string, size: string, price: number, stock = 2) => ({ product_id, size, size_sort: 1, price, stock_online: stock, stock_by_bodega: {}, ifx_created_at: null });
  return {
    preview: false,
    products: [p('shirt', 'Shirt'), p('chino', 'Trousers'), p('cpep01-2600', 'Trousers')],
    variants: [v('shirt', '40', 54.99, 3), v('shirt', '41', 54.99, 0), v('chino', '48', 79.99), v('cpep01-2600', '48', 59.99, 3)],
    images: [{ product_id: 'shirt', url: 'https://x/1.jpg', position: 0, alt_es: null }, { product_id: 'chino', url: 'https://x/2.jpg', position: 0, alt_es: null }, { product_id: 'cpep01-2600', url: 'https://x/3.jpg', position: 0, alt_es: null }],
  };
};

test('checkout prices come from the catalog; promo, stock and shipping rules apply', () => {
  const c = buildCatalog(rows(), 'supabase');
  const q = priceCart(c, [{ slug: 'shirt', size: '40', qty: 3 }, { slug: 'chino', size: '48', qty: 1 }], 'pickup');
  assert.deepEqual(q.errors, []);
  assert.equal(q.subtotal, 244.96);
  assert.equal(q.discount, 44.98, '3 shirts for $119.99');
  assert.deepEqual(q.promos, [{ label: '3 x $119.99', discount: 44.98 }]);
  assert.equal(q.tax, 14, 'ITBMS 7% on 199.98');
  assert.equal(q.total, 213.98);
  assert.equal(q.items[0].price, 54.99, 'browser prices are never used');

  assert.match(priceCart(c, [{ slug: 'shirt', size: '41', qty: 1 }], 'pickup').errors[0], /se agotó/);
  assert.match(priceCart(c, [{ slug: 'nope', size: '40', qty: 1 }], 'pickup').errors[0], /ya no está disponible/);
  const ship = priceCart(c, [{ slug: 'chino', size: '48', qty: 1 }], 'shipping');
  assert.deepEqual([ship.errors, ship.shipping, ship.tax, ship.total], [[], 5, 5.6, 90.59], '$5 delivery below $150, ITBMS on the products only');
  const two = priceCart(c, [{ slug: 'cpep01-2600', size: '48', qty: 2 }], 'shipping');
  assert.deepEqual([two.discount, two.promos, two.bogoDiscount], [20.98, [{ label: '2 x $99', discount: 20.98 }], 0], '2 chinos for $99');
  assert.deepEqual([two.shipping, two.tax, two.total], [5, 6.93, 110.93], '$99 after the promotion is below $150: $5 delivery');
  const free = priceCart(c, [{ slug: 'chino', size: '48', qty: 2 }], 'shipping');
  assert.deepEqual([free.errors, free.shipping, free.total], [[], 0, 171.18], '$159.98: free delivery from $150');
  const four = priceCart(c, [{ slug: 'cpep01-2600', size: '48', qty: 3 }], 'shipping');
  assert.deepEqual([four.subtotal, four.discount, four.shipping], [179.97, 20.98, 0], '$158.99 after the promotion: free');
  const after = priceCart(c, [{ slug: 'shirt', size: '40', qty: 3 }], 'shipping');
  assert.deepEqual([after.subtotal, after.discount, after.shipping], [164.97, 44.98, 5], '$164.97 but $119.99 after 3 x $119.99: $5 delivery (threshold is after discounts)');
  assert.equal(priceCart(c, [{ slug: 'chino', size: '48', qty: 1 }], 'pickup').shipping, 0);
});

test('customer details are validated', () => {
  assert.equal(validateCustomer({ name: 'Ana Pérez', email: 'ana@correo.com', phone: '6123-4567', delivery: 'pickup' }).errors.length, 0);
  const bad = validateCustomer({ name: 'A', email: 'x', phone: '1', delivery: 'shipping' });
  assert.equal(bad.value, null);
  assert.equal(bad.errors.length, 4);
});

test('0003 orders: numbering from 1001, hidden from the public key, re-runnable', async () => {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; grant usage on schema public to anon;`);
  const sql = readFileSync(new URL('../supabase/migrations/0003_orders.sql', import.meta.url), 'utf8');
  await db.exec(sql);
  await db.exec(sql);
  const r = await db.query<{ number: number; status: string }>(`insert into orders(customer_name, email, phone, delivery, items, subtotal, total)
    values ('Ana', 'a@b.co', '61234567', 'pickup', '[]', 119, 119) returning number, status`);
  assert.deepEqual(r.rows[0], { number: 1001, status: 'pending' });
  await assert.rejects(db.exec(`insert into orders(customer_name, email, phone, delivery, items, subtotal, total) values ('x','x','x','pickup','[]',0,0.5)`), /check/i);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from orders'), /permission denied/i);
  await db.close();
});

test('delivery address: street line, barrio, city and country in one line', () => {
  assert.equal(deliveryAddress({ line: ' Calle 50,  PH Torre Global, apto 12B ', barrio: 'Obarrio', reference: 'frente al banco' }),
    'Calle 50, PH Torre Global, apto 12B, Obarrio, Ciudad de Panamá, Panamá (Ref.: frente al banco)');
  assert.equal(deliveryAddress({ line: 'Vía España, casa 4', barrio: '', reference: '' }), 'Vía España, casa 4, Ciudad de Panamá, Panamá');
  assert.deepEqual(BARRIOS, ['Albrook', 'Altos del Golf', 'Avenida Balboa', 'Bella Vista', 'Carrasquilla', 'Casco Viejo', 'Clayton',
    'Coco del Mar', 'Costa del Este', 'El Cangrejo', 'Marbella', 'Obarrio', 'Paitilla', 'Punta Pacífica', 'San Francisco', 'Santa María'], 'only the areas served');
  assert.match(deliveryAreasText(), /^Albrook, Altos del Golf, .* y Santa María$/);
  assert.equal(deliveryAddress({ line: '  ', barrio: 'Obarrio' }), '', 'no street: refused');
  assert.deepEqual(validateCustomer({ name: 'Ana Pérez', email: 'ana@correo.com', phone: '6123-4567', delivery: 'shipping', address: deliveryAddress({ line: '', barrio: 'Obarrio' }) }).errors,
    ['Escribe la dirección de entrega.']);
  assert.equal(new Set(BARRIOS).size, BARRIOS.length, 'no duplicates');
  assert.deepEqual([...BARRIOS].sort((a, b) => a.localeCompare(b, 'es')), BARRIOS, 'alphabetical');
});

test('cart: how much more for free delivery from $150', async () => {
  const { freeShippingLeft } = await import('../src/config/store');
  assert.equal(freeShippingLeft(119.99), 30.01);
  assert.equal(freeShippingLeft(150), 0);
  assert.equal(freeShippingLeft(210), 0);
});
