import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { InterFuerzaClient, FatalIfxError, resolveTotalPages } from '../src/lib/interfuerza/client';

type Handler = (body: Record<string, unknown>, req: IncomingMessage, res: ServerResponse, n: number) => void;

async function mockIfx(handler: Handler) {
  const bodies: Array<Record<string, unknown>> = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw);
      bodies.push(body);
      handler(body, req, res, bodies.length);
    });
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v4/`;
  return { url, bodies, close: () => new Promise<void>(r => server.close(() => r())) };
}

const page = (n: number, total = 3) => ({
  count: total * 25 - 10,
  products: Array.from({ length: n === total ? 15 : 25 }, (_, i) => ({ Producto: { id: `${n}-${i}`, Marca: 'X' }, InStock: [] })),
});

test('resolveTotalPages: explicit pages first, then count / 25', () => {
  assert.equal(resolveTotalPages({ pages: 7, count: 1000 }), 7);
  assert.equal(resolveTotalPages({ totalPages: '4' }), 4);
  assert.equal(resolveTotalPages({ count: 51 }), 3);
  assert.equal(resolveTotalPages({ total: 25 }), 1);
  assert.equal(resolveTotalPages({}), 1);
});

test('walks every page with a NUMERIC page, the token header, products action only', async () => {
  const headers: string[] = [];
  const m = await mockIfx((body, req, res) => {
    headers.push(String(req.headers['x-ifx-token']));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(page(body.page as number)));
  });
  try {
    const c = new InterFuerzaClient({ token: 'tok', gapMs: 0, url: m.url });
    const w = await c.walkAllPages(500);
    assert.equal(w.totalPages, 3);
    assert.equal(w.items.length, 65);
    assert.equal(w.requests, 3);
    assert.deepEqual(m.bodies, [1, 2, 3].map(p => ({ class: 'GET', action: 'products', page: p })));
    for (const b of m.bodies) assert.equal(typeof b.page, 'number');
    assert.deepEqual(headers, ['tok', 'tok', 'tok']);
  } finally { await m.close(); }
});

test('respects the max-pages cap', async () => {
  const m = await mockIfx((body, _req, res) => res.end(JSON.stringify(page(body.page as number, 10))));
  try {
    const w = await new InterFuerzaClient({ token: 't', gapMs: 0, url: m.url }).walkAllPages(2);
    assert.equal(w.reportedPages, 10);
    assert.equal(w.pagesFetched, 2);
    assert.equal(m.bodies.length, 2);
  } finally { await m.close(); }
});

test('pagination-stuck guard: page 2 == page 1 aborts', async () => {
  const m = await mockIfx((_b, _req, res) => res.end(JSON.stringify(page(1))));
  try {
    await assert.rejects(new InterFuerzaClient({ token: 't', gapMs: 0, url: m.url }).walkAllPages(500), /PAGINATION STUCK/);
    assert.equal(m.bodies.length, 2);
  } finally { await m.close(); }
});

test('paces request starts at least gapMs apart', async () => {
  const times: number[] = [];
  const m = await mockIfx((body, _req, res) => { times.push(Date.now()); res.end(JSON.stringify(page(body.page as number))); });
  try {
    await new InterFuerzaClient({ token: 't', gapMs: 150, url: m.url }).walkAllPages(500);
    for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 140, `gap ${times[i] - times[i - 1]}ms`);
  } finally { await m.close(); }
});

test('429 is fatal immediately (no retries that could earn a ban)', async () => {
  const m = await mockIfx((_b, _req, res) => { res.statusCode = 429; res.end('slow down'); });
  try {
    await assert.rejects(new InterFuerzaClient({ token: 't', gapMs: 0, url: m.url }).getProductsPage(1), FatalIfxError);
    assert.equal(m.bodies.length, 1);
  } finally { await m.close(); }
});

test('routes through the proxy with Proxy-Authorization; a 407 is fatal with a Fixie hint', async () => {
  // A fake Fixie that rejects every CONNECT tunnel with 407.
  const seen: Array<{ target?: string; auth?: string }> = [];
  const proxy = createServer();
  proxy.on('connect', (req, socket) => {
    seen.push({ target: req.url, auth: req.headers['proxy-authorization'] });
    socket.end('HTTP/1.1 407 Proxy Authentication Required\r\nContent-Length: 0\r\n\r\n');
  });
  await new Promise<void>(r => proxy.listen(0, '127.0.0.1', r));
  const port = (proxy.address() as AddressInfo).port;
  try {
    const c = new InterFuerzaClient({ token: 't', gapMs: 0, proxyUrl: `http://fixie:wrongpass@127.0.0.1:${port}` });
    assert.equal(c.viaProxy, true);
    await assert.rejects(c.getProductsPage(1), (e: unknown) => e instanceof FatalIfxError && /FIXIE_URL/.test((e as Error).message));
    assert.equal(seen.length, 1, 'fatal: no retries');
    assert.equal(seen[0].target, 'app.interfuerza.com:443');
    assert.equal(seen[0].auth, `Basic ${Buffer.from('fixie:wrongpass').toString('base64')}`);
  } finally { await new Promise<void>(r => proxy.close(() => r())); }
});

test('dry-run probes: warehouses has no page; a refused permission is reported, not thrown', async () => {
  const m = await mockIfx((body, _req, res) => {
    if (body.action === 'warehouses') res.end(JSON.stringify({ warehouses: [{ Nombre: 'TIENDA', Tienda: 'YES' }], count: 1 }));
    else { res.statusCode = 403; res.end('{"error":"permission"}'); }
  });
  try {
    const c = new InterFuerzaClient({ token: 't', gapMs: 0, url: m.url });
    const w = await c.probe('warehouses');
    assert.ok(w.ok && Array.isArray(w.data.warehouses));
    const e = await c.probe('products-eshop');
    assert.ok(!e.ok && /403/.test(e.error));
    assert.deepEqual(m.bodies, [{ class: 'GET', action: 'warehouses' }, { class: 'GET', action: 'products-eshop', page: 1 }]);
  } finally { await m.close(); }
});

test('refuses any non-inventory action', async () => {
  const c = new InterFuerzaClient({ token: 't', gapMs: 0, url: 'http://127.0.0.1:9/' });
  // @ts-expect-error: invoices is deliberately not an allowed action
  const r = await c.probe('invoices');
  assert.ok(!r.ok && /inventory only/.test(r.error));
  assert.equal(c.requests, 0, 'nothing was sent');
});

test('page 1 with no products list fails loudly', async () => {
  const m = await mockIfx((_b, _req, res) => res.end(JSON.stringify({ error: 'bad token' })));
  try {
    await assert.rejects(new InterFuerzaClient({ token: 't', gapMs: 0, url: m.url }).walkAllPages(500), /no products.*error/);
  } finally { await m.close(); }
});
