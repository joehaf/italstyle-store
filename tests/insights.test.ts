import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { classifySource, cleanPath, deviceOf, geoFrom, isBot, rowsFrom } from '../src/lib/insights';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const headers = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null });

test('traffic sources: UTM tags, ad clicks and referrers', () => {
  const s = (l: Parameters<typeof classifySource>[0]) => classifySource(l, 'www.danjohnpanama.com').source;
  assert.equal(s({ gclid: true, ref: 'https://www.google.com/' }), 'Google Ads');
  assert.equal(s({ utm_source: 'google', utm_medium: 'cpc' }), 'Google Ads');
  assert.equal(s({ ref: 'https://www.google.com.pa/' }), 'Google (búsqueda)');
  assert.equal(s({ ref: 'https://l.instagram.com/' }), 'Instagram');
  assert.equal(s({ utm_source: 'ig', utm_medium: 'social' }), 'Instagram');
  assert.equal(s({ ref: 'https://lm.facebook.com/' }), 'Facebook');
  assert.equal(s({ utm_source: 'whatsapp' }), 'WhatsApp');
  assert.equal(s({ ref: 'https://web.whatsapp.com/' }), 'WhatsApp');
  assert.equal(s({ ref: 'https://www.bing.com/' }), 'Otros buscadores');
  assert.equal(s({ ref: 'https://blog.example.org/post' }), 'Otros sitios');
  assert.equal(s({ ref: 'https://www.danjohnpanama.com/coleccion/camisas' }), 'Directo', 'own site');
  assert.equal(s({ ref: 'https://secure.paguelofacil.com/x' }), 'Directo', 'back from the payment page');
  assert.equal(s({}), 'Directo');
  assert.equal(classifySource({ ref: 'https://blog.example.org/post' }).referrerHost, 'blog.example.org');
});

test('paths, devices, bots and location', () => {
  assert.equal(cleanPath('/producto/camisa?talla=40#x'), '/producto/camisa');
  assert.equal(cleanPath('/pedido/7d3f-uuid?Estado=Aprobada'), '/pedido', 'order ids are not kept');
  assert.equal(cleanPath('/coleccion/camisas/'), '/coleccion/camisas');
  assert.equal(deviceOf(IPHONE), 'móvil');
  assert.equal(deviceOf(MAC), 'computadora');
  assert.equal(deviceOf('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), 'tablet');
  assert.ok(isBot('Googlebot/2.1') && isBot('facebookexternalhit/1.1') && isBot('WhatsApp/2.23') && isBot(''));
  assert.ok(!isBot(IPHONE));
  assert.deepEqual(geoFrom(headers({ 'x-vercel-ip-country': 'PA', 'x-vercel-ip-country-region': '8', 'x-vercel-ip-city': 'Panam%C3%A1' })),
    { country: 'PA', region: 'Panamá', city: 'Panamá' });
  assert.deepEqual(geoFrom(headers({})), { country: null, region: null, city: null });
});

test('a batch from the browser becomes clean rows (or nothing)', () => {
  const geo = { country: 'PA', region: 'Panamá', city: 'Panamá' };
  const rows = rowsFrom({
    v: 'visitor-1234', s: 'session-1234', n: true, l: { ref: 'https://l.instagram.com/' },
    e: [{ t: 'page_view', p: '/producto/camisa?x=1' }, { t: 'page_time', p: '/', d: 12_345 }, { t: 'page_time', p: '/', d: 0 },
        { t: 'add_to_cart', slug: 'camisa', label: 'Camisa', size: '40', value: 54.999 }, { t: 'hack' }, { t: 'page_view', p: '/x', email: 'a@b.c' }],
  }, { ua: IPHONE, geo });
  assert.ok(rows);
  assert.deepEqual(rows!.map(r => r.type), ['page_view', 'page_time', 'add_to_cart', 'page_view'], 'unknown types and empty times dropped');
  assert.equal(rows![0].source, 'Instagram');
  assert.equal(rows![0].new_visitor, true);
  assert.equal(rows![0].device, 'móvil');
  assert.equal(rows![0].city, 'Panamá');
  assert.equal(rows![0].path, '/producto/camisa');
  assert.equal(rows![1].source, null, 'session details on the first event only');
  assert.equal(rows![1].duration_ms, 12_345);
  assert.equal(rows![2].value, 55);
  assert.ok(!JSON.stringify(rows).includes('a@b.c'), 'nothing outside the known fields is stored');
  assert.equal(rowsFrom({ v: 'x', s: 'session-1234', e: [{ t: 'page_view' }] }, { ua: IPHONE, geo }), null, 'bad ids');
  assert.equal(rowsFrom({ v: 'visitor-1234', s: 'session-1234', e: [] }, { ua: IPHONE, geo }), null);
  assert.equal(rowsFrom(null, { ua: IPHONE, geo }), null);
});

test('analytics migration: dashboard totals, visits, journey; the public key reads nothing', async () => {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin; grant usage on schema public to anon, authenticated, service_role;`);
  await db.exec(readFileSync(new URL('../supabase/migrations/0003_orders.sql', import.meta.url), 'utf8'));
  const sql = readFileSync(new URL('../supabase/migrations/0009_analytics.sql', import.meta.url), 'utf8');
  await db.exec(sql);
  await db.exec(sql);   // safe to run twice

  const ev = (s: string, v: string, type: string, min: number, extra: Record<string, unknown> = {}) => {
    const cols = ['visitor_id', 'session_id', 'type', 'at', ...Object.keys(extra)];
    const vals = [v, s, type, `2026-12-14T15:${String(min).padStart(2, '0')}:00Z`, ...Object.values(extra)];
    return db.query(`insert into analytics_events (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})`, vals);
  };
  // Visit A: Instagram, new, Panamá, views a shirt, picks a size, adds, checks out, buys.
  await ev('sA', 'v1', 'page_view', 0, { path: '/', source: 'Instagram', new_visitor: true, device: 'móvil', country: 'PA', region: 'Panamá', city: 'Panamá' });
  await ev('sA', 'v1', 'page_time', 1, { path: '/', duration_ms: 30_000 });
  await ev('sA', 'v1', 'page_view', 1, { path: '/producto/camisa' });
  await ev('sA', 'v1', 'product_view', 1, { path: '/producto/camisa', slug: 'camisa', label: 'Camisa blanca', value: 54.99 });
  await ev('sA', 'v1', 'size_select', 2, { slug: 'camisa', label: 'Camisa blanca', size: '40' });
  await ev('sA', 'v1', 'add_to_cart', 2, { slug: 'camisa', label: 'Camisa blanca', size: '40', value: 54.99 });
  await ev('sA', 'v1', 'begin_checkout', 3, { path: '/checkout', value: 54.99 });
  await ev('sA', 'v1', 'page_view', 3, { path: '/checkout' });
  await ev('sA', 'v1', 'order_placed', 5, { path: '/pedido', value: 58.84 });
  // Visit B: same browser later, direct, only the home page.
  await ev('sB', 'v1', 'page_view', 40, { path: '/', new_visitor: false, device: 'móvil', city: 'Panamá', region: 'Panamá', country: 'PA' });
  // Visits C..G: Google, view the shirt but don't add it.
  for (const s of ['sC', 'sD', 'sE', 'sF', 'sG']) {
    await ev(s, `v-${s}`, 'page_view', 10, { path: '/producto/camisa', source: 'Google (búsqueda)', new_visitor: true, device: 'computadora', country: 'PA', region: 'Panamá Oeste', city: 'La Chorrera' });
    await ev(s, `v-${s}`, 'product_view', 10, { slug: 'camisa', label: 'Camisa blanca' });
  }
  await db.exec(`insert into orders (customer_name, email, phone, delivery, address, items, subtotal, total, status, created_at)
    values ('x','x@x.co','6000-0000','shipping','Calle 50, Edificio X, Obarrio, Ciudad de Panamá, Panamá','[]',54.99,58.84,'paid','2026-12-14T15:05:00Z'),
           ('y','y@y.co','6000-0001','pickup',null,'[]',20,21.4,'paid','2026-12-14T16:00:00Z'),
           ('z','z@z.co','6000-0002','shipping','Vía Porras 3, Ciudad de Panamá, Panamá','[]',30,32.1,'pending','2026-12-14T16:00:00Z')`);

  const { rows: [{ d }] } = await db.query<{ d: any }>(`select analytics_dashboard('2026-12-14T00:00:00Z', '2026-12-15T00:00:00Z', array['Obarrio','Paitilla']) as d`);   // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.deepEqual(d.totals, { sessions: 7, visitors: 6, pages: 9, avg_seconds: 43, bounces: 6, new_visitors: 6 });
  assert.deepEqual(d.funnel, { sessions: 7, viewed: 6, sized: 1, added: 1, checkout: 1, ordered: 1 });
  assert.deepEqual(d.sources.map((s: any) => [s.source, s.sessions, s.ordered]), [['Google (búsqueda)', 5, 0], ['Directo', 1, 0], ['Instagram', 1, 1]]);   // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.deepEqual(d.visitors_by_day, [{ day: '2026-12-14', new: 6, returning: 1 }]);
  assert.equal(d.locations[0].city, 'La Chorrera');
  const home = d.pages.find((p: any) => p.path === '/');   // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.deepEqual([home.views, home.avg_seconds, home.exits], [2, 15, 1]);
  assert.deepEqual(d.products_low, [{ slug: 'camisa', label: 'Camisa blanca', views: 6, sized: 1, added: 1 }]);
  assert.deepEqual(d.order_areas.map((a: any) => [a.area, a.orders]).sort(), [['Obarrio', 1], ['Retiro en tienda', 1]]);   // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.deepEqual(d.orders, { count: 2, total: 80.24 });

  const { rows: [{ v }] } = await db.query<{ v: any }>(`select analytics_sessions('2026-12-14T00:00:00Z', '2026-12-15T00:00:00Z', 10, 'order') as v`);   // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.deepEqual(v.map((x: any) => [x.session_id, x.landing, x.exit_path, Number(x.order_value)]), [['sA', '/', '/checkout', 58.84]]);   // eslint-disable-line @typescript-eslint/no-explicit-any
  const { rows: [{ j }] } = await db.query<{ j: any }>(`select analytics_journey('sA') as j`);   // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.deepEqual(j.map((s: any) => s.type), ['page_view', 'page_time', 'page_view', 'product_view', 'size_select', 'add_to_cart', 'begin_checkout', 'page_view', 'order_placed']);   // eslint-disable-line @typescript-eslint/no-explicit-any

  await db.exec('set role anon');
  await assert.rejects(db.query('select * from analytics_events'), /permission denied/);
  await assert.rejects(db.query(`select analytics_dashboard(now() - interval '1 day', now())`), /permission denied/);
  await assert.rejects(db.query(`insert into analytics_events (visitor_id, session_id, type) values ('a','b','page_view')`), /permission denied/);
  await db.exec('reset role');
});
