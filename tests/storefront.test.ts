import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, collectionView, getProduct, keepSetsTogether, mixNew, packRows, pagesShowing, refreshWindow, searchProducts, toBuyBox, toCard, unpackRows, withDetails, type CatalogRows } from '../src/lib/catalog';
import { buildDemoRows } from '../src/lib/demo-catalog';
import type { FullProduct } from '../src/lib/catalog-types';
import { COLLECTIONS, displayName, colorLabel } from '../src/lib/naming';

test('Spanish display names agree in gender and number', () => {
  assert.equal(displayName('Shirt', 'Bianco'), 'Camisa blanca');
  assert.equal(displayName('Suit', 'Navy'), 'Traje azul marino');
  assert.equal(displayName('Socks', 'Blu'), 'Medias azules');
  assert.equal(displayName('Shoes', 'Nero'), 'Zapatos negros');
  assert.equal(displayName('Belt', 'Testa di moro'), 'Cinturón marrón oscuro');
  assert.equal(displayName('Shoes', 'Marrone'), 'Zapatos marrones');
  assert.equal(displayName('Polo', 'Turchese scuro'), 'Polo turquesa oscuro');
  assert.equal(displayName('Shirt', 'Lavanda'), 'Camisa lavanda');   // unknown colour: kept
  assert.equal(colorLabel('panna'), 'Crema');
});

const rows = (preview: boolean): CatalogRows => {
  const p = (id: string, status: string, color = 'Bianco', style = 'S1') => ({
    id, style_code: style, color, category: 'Shirt', slug: id, name_es: null, description_es: null,
    composition: null, care: null, fit: null, status, featured: false,
  });
  const v = (product_id: string, stock: number, price = 54.99) => ({
    product_id, size: '40', size_sort: 400, price, stock_online: stock, stock_by_bodega: { BodegaMultiplaza: stock }, ifx_created_at: null,
  });
  return {
    preview,
    products: [p('draft', 'draft'), p('pub-photo', 'published', 'Celeste'), p('pub-nophoto', 'published', 'Rosa'), p('hidden', 'hidden'), p('soldout', 'draft', 'Nero', 'S2'), p('noprice', 'draft', 'Blu', 'S3')],
    variants: [v('draft', 2), v('pub-photo', 1), v('pub-nophoto', 1), v('hidden', 5), v('soldout', 0), v('noprice', 3, 0)],
    images: [{ product_id: 'pub-photo', url: 'https://x/1.jpg', position: 0, alt_es: null }],
  };
};

test('live: only published products with a photo and a price; hidden never', () => {
  const c = buildCatalog(rows(false), 'supabase');
  assert.deepEqual(c.products.map(p => p.slug), ['pub-photo']);
});

test('preview: drafts and photo-less products have pages; lists show only in-stock colours with a photo', () => {
  const c = buildCatalog(rows(true), 'supabase');
  assert.deepEqual(c.products.map(p => p.slug).sort(), ['draft', 'pub-nophoto', 'pub-photo', 'soldout']);
  const listed = collectionView(c, 'camisas')!.products.map(p => p.slug).sort();
  assert.deepEqual(listed, ['pub-photo'], 'sold-out and photo-less pages exist but are not listed');
  const draft = c.products.find(p => p.slug === 'draft')!;
  assert.equal(draft.name, 'Camisa blanca');
  assert.deepEqual(draft.swatches.map(s => s.label).sort(), ['Blanco', 'Celeste', 'Rosa'], 'colours of the same style');
  assert.equal(draft.sizes[0].atStore, true);
  assert.deepEqual(searchProducts(c, 'camisa CELESTE').map(p => p.slug), ['pub-photo']);
});

// ─── Suits and the 8 clothing categories ────────────────────────────────────
const suitRows = (): CatalogRows => {
  const p = (id: string, style: string, category: string, color = 'Blu') => ({
    id, style_code: style, color, category, slug: id, name_es: null, description_es: null,
    composition: null, care: null, fit: null, status: 'draft', featured: false,
  });
  const v = (product_id: string, size: string, stock = 1) => ({
    product_id, size, size_sort: Number(size) * 10, price: 189.99, stock_online: stock, stock_by_bodega: {}, ifx_created_at: null,
  });
  return {
    preview: true,
    products: [
      p('jacket', 'CONG80-R008', 'Modular Jacket'), p('pants', 'CONP12-R008', 'Modular Pants'),
      p('vest', 'COND02-R008', 'Modular Vest'),
      p('jacket-grey', 'CONG80-R008', 'Modular Jacket', 'Grigio'),           // no grey trousers → Blazers
      p('pants-alone', 'CONP44-R999', 'Modular Pants'),                     // no jacket → Pantalones
      p('blazer', 'XUTG26-5035', 'Blazer', 'Royal'), p('trousers', 'XUTP02-5035', 'Trousers', 'Royal'),
      p('tux', 'CONA14-R320', 'Suit', 'Nero'), p('polo', 'XUOS22-2031', 'Polo'), p('shoes', 'XUTK33-0006', 'Shoes'),
      p('tee', 'XUTI03-2014', 'T-Shirt'), p('swim', 'XUTH02-6227', 'Swimwear'), p('gilet', 'COND02-R330', 'Vest', 'Nero'),
    ],
    variants: [
      v('jacket', '48'), v('jacket', '50'), v('pants', '46'), v('pants', '48', 0), v('vest', '48'),
      v('jacket-grey', '50'), v('pants-alone', '48'), v('blazer', '50'), v('trousers', '48'),
      v('tux', '50'), v('polo', '50'), v('shoes', '42'), v('tee', '50'), v('swim', '50'), v('gilet', '50'),
    ],
    images: ['jacket', 'pants', 'vest', 'jacket-grey', 'pants-alone', 'blazer', 'trousers', 'tux', 'polo', 'shoes', 'tee', 'swim', 'gilet']
      .map(id => ({ product_id: id, url: `https://x/${id}.jpg`, position: 0, alt_es: null })),
  };
};

test('admin change: only the pages showing the products are rebuilt; a menu change rebuilds everything', () => {
  const live = (r: CatalogRows) => ({ ...r, preview: false });
  const hide = (ids: string[]) => { const r = live(suitRows()); r.products = r.products.map(p => (ids.includes(p.id) ? { ...p, status: 'hidden' } : p)); return buildCatalog(r, 'supabase'); };
  const before = buildCatalog(live(suitRows()), 'supabase');
  const pages = pagesShowing(before, hide(['pants']), ['pants'], ['CONP12-R008'])!;
  for (const path of ['/', '/producto/pants', '/producto/jacket', '/producto/vest', '/coleccion/trajes', '/coleccion/ropa', '/coleccion/todo']) {
    assert.ok(pages.includes(path), `${path} shows the trousers (or offers them as the suit's piece)`);
  }
  for (const path of ['/producto/polo', '/producto/shoes', '/coleccion/polos', '/coleccion/zapatos', '/coleccion/accesorios']) {
    assert.ok(!pages.includes(path), `${path} doesn't show them`);
  }
  assert.ok(pages.length < before.products.length + 5, 'far fewer than every page');
  // Other colours of the style: their colour dots change.
  assert.ok(pagesShowing(before, hide(['jacket-grey']), ['jacket-grey'], ['CONG80-R008'])!.includes('/producto/jacket'));
  // The only swimsuit hidden: Swimwear leaves the menu, which is on every page.
  assert.equal(pagesShowing(before, hide(['swim']), ['swim'], ['XUTH02-6227']), null);
});

test('product page details: its own texts and all its photos, on top of the light catalog', () => {
  const p = buildCatalog(suitRows(), 'supabase').products.find(x => x.slug === 'jacket')!;
  assert.equal(p.id, 'jacket', 'the database id travels with the product (server side)');
  assert.equal(p.description, null, 'the light catalog has no texts');
  const full = withDetails(p, { description_es: 'Saco de lana.', composition: '100% lana', care: null, fit: 'Slim' },
    [2, 0, 1].map(position => ({ product_id: 'jacket', url: `https://x/${position}.jpg`, position, alt_es: null })));
  assert.equal(full.description, 'Saco de lana.');
  assert.equal(full.fit, 'Slim');
  assert.deepEqual(full.images.map(i => i.url), ['https://x/0.jpg', 'https://x/1.jpg', 'https://x/2.jpg'], 'all photos, in order');
  assert.deepEqual(withDetails(p, null, []).images, p.images, 'no rows (or an error): keeps what it had');
  assert.ok(!('id' in toBuyBox(p)), 'the id is not sent to the browser');
});

test('cards carry only size + in stock; the product page keeps store and code stock', () => {
  const p = buildCatalog(suitRows(), 'supabase').products.find(x => x.slug === 'jacket')!;
  assert.deepEqual(Object.keys(toCard(p).sizes[0]).sort(), ['inStock', 'size']);
  assert.ok('refs' in toBuyBox(p).sizes[0] && 'atStore' in toBuyBox(p).sizes[0]);
});

test('modular jacket + trousers of the same line/fabric/colour are one suit, shown in Trajes', () => {
  const c = buildCatalog(suitRows(), 'supabase');
  const by = (s: string) => c.products.find(p => p.slug === s)!;
  assert.equal(by('jacket').suitRole, 'jacket');
  assert.deepEqual(by('jacket').suit.map(s => [s.slug, s.role]), [['pants', 'pants'], ['vest', 'vest']]);
  assert.deepEqual(by('pants').suit.map(s => s.slug), ['jacket', 'vest']);
  assert.deepEqual(by('pants').suit[0].sizes.map(s => [s.size, s.inStock]), [['48', true], ['50', true]], 'partner keeps its own sizes');
  assert.equal(by('jacket-grey').suitRole, null, 'no matching grey trousers');
  assert.equal(by('jacket').collectionSlug, 'trajes');

  const trajes = collectionView(c, 'trajes')!;
  assert.deepEqual(trajes.products.map(p => p.slug).sort(), ['blazer', 'jacket', 'pants', 'trousers', 'tux', 'vest']);
  assert.deepEqual(trajes.categories.map(([k]) => k), ['suit', 'jacket', 'pants', 'vest']);
  assert.equal(trajes.products.find(p => p.slug === 'tux')!.chip, 'suit');
  assert.deepEqual(trajes.products.map(p => p.slug), ['blazer', 'trousers', 'jacket', 'pants', 'vest', 'tux'], 'each jacket followed by its trousers (and waistcoat); complete suits after');
  assert.equal(trajes.keepOrder, true);

  const list = (slug: string) => collectionView(c, slug)!.products.map(p => p.slug).sort();
  assert.deepEqual(list('blazers'), ['blazer', 'jacket-grey'], 'paired Blazer-category jacket also stays in Blazers; paired modular does not');
  assert.deepEqual(list('pantalones'), ['pants-alone', 'trousers']);
  assert.deepEqual(list('t-shirts'), ['tee']);
  assert.deepEqual(list('polos'), ['polo']);
  assert.deepEqual(list('swimwear'), ['swim']);
  assert.deepEqual(list('gilets'), ['gilet', 'vest'], 'classic gilet + the suit waistcoat (also shown in Trajes)');
  assert.deepEqual(list('zapatos'), ['shoes']);
  assert.equal(collectionView(c, 'sacos'), null, 'old slug is a redirect, not a collection');
});

test('merged codes: alias products hidden; R300 trousers pair with the R330 jacket', () => {
  const p = (id: string, style: string, category: string) => ({
    id, style_code: style, color: 'Blu', category, slug: id, name_es: null, description_es: null,
    composition: null, care: null, fit: null, status: 'draft', featured: false,
  });
  const v = (product_id: string) => ({ product_id, size: '50', size_sort: 500, price: 189.99, stock_online: 2, stock_by_bodega: {}, ifx_created_at: null });
  const c = buildCatalog({
    preview: true,
    products: [p('jacket', 'CONG86-R330', 'Modular Jacket'), p('old-jacket', 'CONG80-R300', 'Modular Jacket'),
      p('pants-flat', 'CONP02-R300', 'Modular Pants'), p('pants-pinces', 'CONP12-R300', 'Modular Pants')],
    variants: [v('jacket'), v('old-jacket'), v('pants-flat'), v('pants-pinces')],
    images: [],
  }, 'supabase');
  assert.deepEqual(c.products.map(x => x.slug).sort(), ['jacket', 'pants-flat', 'pants-pinces'], 'CONG80-R300 is merged into CONG86-R330');
  assert.deepEqual(c.products.find(x => x.slug === 'jacket')!.suit.map(s => s.slug).sort(), ['pants-flat', 'pants-pinces']);
});

test('hand-added photos fill a product without imported photos (CONG50-R300 negro)', () => {
  const p = (id: string, color: string) => ({
    id, style_code: 'CONG50-R300', color, category: 'Modular Jacket', slug: id, name_es: null, description_es: null,
    composition: null, care: null, fit: null, status: 'published', featured: false,
  });
  const v = (product_id: string) => ({
    product_id, size: '50', size_sort: 500, price: 199, stock_online: 1, stock_by_bodega: { BodegaMultiplaza: 1 }, ifx_created_at: null,
  });
  const c = buildCatalog({
    preview: false,
    products: [p('negro', 'NERO'), p('blu', 'Blu')],
    variants: [v('negro'), v('blu')],
    images: [],
  }, 'supabase');
  assert.deepEqual(c.products.map(x => x.slug), ['negro']);
  assert.equal(c.products[0].image, '/products/cong50-r300-negro/1.jpg');
  assert.equal(c.products[0].images.length, 4);
});

test('launch rules: any product with a photo shows (draft too), hidden never; old merged addresses redirect', () => {
  const p = (id: string, status: string, style = 'S-' + id, color = 'Blu') => ({ id, style_code: style, color, category: 'Suit', slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status, featured: false });
  const v = (product_id: string) => ({ product_id, size: '50', size_sort: 1, price: 269.99, stock_online: 1, stock_by_bodega: {}, ifx_created_at: null });
  const img = (product_id: string) => ({ product_id, url: `https://x/${product_id}.jpg`, position: 0, alt_es: null });
  const c = buildCatalog({
    preview: false,
    products: [p('draft-photo', 'draft'), p('draft-nophoto', 'draft'), p('hidden-photo', 'hidden'), p('tux-new', 'draft', 'CONA14-R320'), p('tux-old', 'draft', 'CONA14-R300')],
    variants: ['draft-photo', 'draft-nophoto', 'hidden-photo', 'tux-new', 'tux-old'].map(v),
    images: ['draft-photo', 'hidden-photo', 'tux-new', 'tux-old'].map(img),
  }, 'supabase');
  assert.deepEqual(c.products.map(x => x.slug).sort(), ['draft-photo', 'tux-new']);
  assert.deepEqual(c.redirects, { 'tux-old': 'tux-new' });
});

test('"Completa el traje" never suggests another piece of the same kind', () => {
  const p = (id: string, style: string, category: string) => ({ id, style_code: style, color: 'Blu', category, slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status: 'draft', featured: false });
  const v = (product_id: string) => ({ product_id, size: '50', size_sort: 1, price: 99, stock_online: 1, stock_by_bodega: {}, ifx_created_at: null });
  const c = buildCatalog({
    preview: true,
    products: [p('j1', 'CONG86-R330', 'Modular Jacket'), p('j2', 'CONG50-R300', 'Modular Jacket'), p('p1', 'CONP02-R300', 'Modular Pants')],
    variants: ['j1', 'j2', 'p1'].map(v), images: [],
  }, 'supabase');
  const by = (s: string) => c.products.find(x => x.slug === s)!;
  assert.deepEqual(by('j1').suit.map(s => s.slug), ['p1'], 'jacket page: trousers only');
  assert.deepEqual(by('p1').suit.map(s => s.slug).sort(), ['j1', 'j2'], 'trousers page: both jackets');
});

test('Ceremonia: tuxedos (black first) → CONC22-1101 shirt → bow ties → braces; search understands tuxedo, bow tie, plurals', async () => {
  const { searchProducts } = await import('../src/lib/catalog');
  const p = (id: string, style: string, category: string, color: string, name: string) => ({ id, style_code: style, color, category, slug: id, name_es: name, description_es: null, composition: null, care: null, fit: null, status: 'draft', featured: false });
  const v = (product_id: string) => ({ product_id, size: 'U', size_sort: 1, price: 49, stock_online: 2, stock_by_bodega: {}, ifx_created_at: null });
  const ids = ['tux-blu', 'tux-nero', 'suit', 'shirt', 'shirt2', 'bow-blu', 'bow-nero', 'braces', 'tie'];
  const c = buildCatalog({
    preview: false,
    products: [
      p('tux-blu', 'CONA14-R320', 'Suit', 'Blu', 'Esmoquin con solapa chal azul'), p('tux-nero', 'CONA04-R320', 'Suit', 'Nero', 'Esmoquin con solapa de pico negro'),
      p('suit', 'CONA01-R300', 'Suit', 'Blu', 'Traje clásico azul'), p('shirt', 'CONC22-1101', 'Shirt', 'Bianco', 'Camisa de esmoquin blanca'),
      p('shirt2', 'CONC11-1101', 'Shirt', 'Bianco', 'Camisa piqué blanca'), p('bow-blu', 'CONT20-3100', 'Bow Tie', 'Blu', 'Corbatín de seda azul'),
      p('bow-nero', 'CONT20-3100', 'Bow Tie', 'Nero', 'Corbatín de seda negro'), p('braces', 'CONU10-1000', 'Braces', 'Nero', 'Tirantes negros'),
      p('tie', 'CONT05-3109', 'Tie', 'Blu', 'Corbata de sarga azul'),
    ],
    variants: ids.map(v),
    images: ids.map(id => ({ product_id: id, url: `https://x/${id}.jpg`, position: 0, alt_es: null })),
  }, 'supabase');
  const view = collectionView(c, 'ceremonia')!;
  assert.deepEqual(view.products.map(x => x.slug), ['tux-nero', 'tux-blu', 'shirt', 'bow-nero', 'bow-blu', 'braces']);
  assert.deepEqual(view.categories.map(([k]) => k), ['esmoquin', 'camisa', 'corbatin', 'tirantes']);

  const s = (q: string) => searchProducts(c, q).map(x => x.slug).sort();
  assert.deepEqual(s('tuxedo'), ['shirt', 'tux-blu', 'tux-nero'], 'the tuxedo shirt too');
  assert.deepEqual(s('black tuxedo'), ['tux-nero']);
  assert.deepEqual(s('esmoquines'), ['shirt', 'tux-blu', 'tux-nero']);
  assert.deepEqual(s('bow tie'), ['bow-blu', 'bow-nero']);
  assert.deepEqual(s('pajarita negra'.replace('negra', 'negro')), ['bow-nero']);
  assert.deepEqual(s('suspenders'), ['braces']);
  assert.deepEqual(s('braces'), ['braces'], 'belts in the same collection do not match');
  assert.deepEqual(s('camisas'), ['shirt', 'shirt2']);
});

test('hand-added photos and name for CPER05-1620 navy and sand, whatever InterFuerza calls the colour', async () => {
  const { colorLabel } = await import('../src/lib/naming');
  assert.equal(colorLabel('Sand'), 'Arena');
  const p = (id: string, color: string) => ({ id, style_code: 'CPER05-1620', color, category: 'Bermuda', slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status: 'draft', featured: false });
  const c = buildCatalog({
    preview: false,
    products: [p('navy', 'Navy'), p('sand', 'Sand'), p('green', 'Verde')],
    variants: ['navy', 'sand', 'green'].map(id => ({ product_id: id, size: '48', size_sort: 1, price: 59.99, stock_online: 1, stock_by_bodega: {}, ifx_created_at: null })),
    images: [],
  }, 'supabase');
  const by = (s: string) => c.products.find(x => x.slug === s)!;
  assert.deepEqual(c.products.map(x => x.slug).sort(), ['navy', 'sand'], 'green has no photos yet');
  assert.equal(by('navy').images.length, 4);
  assert.equal(by('sand').images.length, 3);
  assert.equal(by('navy').name, 'Bermuda de lino con cordón azul marino');
  assert.equal(by('sand').colorLabel, 'Arena');
});

test('a wrong import is replaced: CPER05-1620 white gets its own photos, name, description and composition', () => {
  const c = buildCatalog({
    preview: false,
    products: [{ id: 'w', style_code: 'CPER05-1620', color: 'Bianco', category: 'Short', slug: 'w', name_es: 'Bermuda con pinzas blanca', description_es: 'Texto de otra bermuda', composition: '100% algodón', care: null, fit: 'Regular fit', status: 'draft', featured: false }],
    variants: [{ product_id: 'w', size: '48', size_sort: 1, price: 59.99, stock_online: 1, stock_by_bodega: {}, ifx_created_at: null }],
    images: [{ product_id: 'w', url: 'https://cdn.shopify.com/Bermuda-con-pinces-avion.jpg', position: 0, alt_es: null }],
  }, 'supabase');
  const p = c.products[0];
  assert.equal(p.name, 'Bermuda de lino con cordón blanca');
  assert.deepEqual(p.images.map(i => i.url), ['/products/cper05-1620-blanco/1.jpg', '/products/cper05-1620-blanco/2.jpg', '/products/cper05-1620-blanco/3.jpg']);
  assert.match(p.description!, /lino y algodón/);
  assert.equal(p.composition, '55% lino, 45% algodón');
  assert.equal(p.fit, null);
});

test('a product that exists without a photo has a page (Agotado), never a list entry; hidden stays 404', () => {
  const p = (id: string, status: string) => ({ id, style_code: 'XUOG80-3622', color: 'Blu', category: 'Blazer', slug: id, name_es: null, description_es: null, composition: null, care: null, fit: null, status, featured: false });
  const c = buildCatalog({
    preview: false,
    products: [p('nophoto', 'draft'), p('hidden', 'hidden')],
    variants: ['nophoto', 'hidden'].map(id => ({ product_id: id, size: '50', size_sort: 1, price: 174.99, stock_online: 2, stock_by_bodega: {}, ifx_created_at: null })),
    images: [{ product_id: 'hidden', url: 'https://x/h.jpg', position: 0, alt_es: null }],
  }, 'supabase');
  assert.deepEqual(c.products.map(x => x.slug), [], 'not listed anywhere');
  const page = getProduct(c, 'nophoto')!;
  assert.ok(page, 'page answers');
  assert.equal(page.inStock, false);
  assert.ok(page.sizes.every(s => !s.inStock), 'nothing can be bought from it');
  assert.equal(page.collectionSlug, 'blazers');
  assert.equal(getProduct(c, 'hidden'), null, 'hidden stays 404');
});

test('Nuevos ingresos: newest first, a modular jacket with its trousers on one row', () => {
  const rows = suitRows();
  rows.products = rows.products.filter(p => p.id !== 'vest');
  rows.variants = rows.variants.filter(v => v.product_id !== 'vest');
  const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
  const created: Record<string, number> = { polo: 1, jacket: 2, shoes: 3, tee: 4 };   // the trousers are older
  for (const v of rows.variants) v.ifx_created_at = created[v.product_id] ? daysAgo(created[v.product_id]) : '2024-01-01T00:00:00Z';
  const view = collectionView(buildCatalog(rows, 'supabase'), 'nuevos')!;
  assert.deepEqual(view.products.map(p => p.slug), ['polo', 'shoes', 'jacket', 'pants', 'tee'],
    'the trousers come with the jacket, and the pair starts a row (shoes moved up one place)');
  assert.equal(view.keepOrder, true);

  // A product hand-added to the section goes first; the pair still starts a row.
  const edited = buildCatalog({ ...rows, overrides: [{ section: 'nuevos', product_slug: 'blazer', mode: 'add' }] }, 'supabase');
  assert.deepEqual(collectionView(edited, 'nuevos')!.products.map(p => p.slug), ['blazer', 'polo', 'shoes', 'tee', 'jacket', 'pants']);

  // Chips by collection, in menu order; the suit pieces stay together under Trajes.
  assert.deepEqual(view.categories.map(([k]) => k), ['trajes', 'polos', 'zapatos', 't-shirts'].sort((a, b) =>
    COLLECTIONS.findIndex(c => c.slug === a) - COLLECTIONS.findIndex(c => c.slug === b)));
  assert.deepEqual(view.products.filter(p => p.chip === 'trajes').map(p => p.slug), ['jacket', 'pants']);
  assert.ok(view.products.every(p => view.categories.some(([k]) => k === p.chip)), 'every product sits under a chip');
});

test('categories: new arrivals mixed in every other place; featured stay on top', () => {
  const p = (slug: string, units: number, isNew = false, featured = false) =>
    ({ slug, units, isNew, featured, sizes: [{ size: '50', inStock: true }], suitRole: null }) as unknown as FullProduct;
  const list = [p('basic-1', 90), p('basic-2', 80), p('basic-3', 70), p('new-1', 3, true), p('new-2', 2, true), p('star', 1, false, true)];
  assert.deepEqual(mixNew(list).map(x => x.slug), ['star', 'basic-1', 'new-1', 'basic-2', 'new-2', 'basic-3']);
  assert.deepEqual(keepSetsTogether(list, list).map(x => x.slug), list.map(x => x.slug), 'no suits: order unchanged');
});

test('chino colours (and other new ones) have their own swatch and Spanish name', async () => {
  const { colorHex, fixColorInName } = await import('../src/lib/naming');
  const grey = '#BDBDBD';
  for (const c of ['Light blu', 'Skyblu', 'Light grey', 'Gesso', 'Cream', 'Taupe', 'Avion', 'Denim', 'Cielo', 'Indaco', 'Mastice']) {
    assert.notEqual(colorHex(c), grey, c);
  }
  assert.deepEqual(['Light blu', 'Skyblu', 'Gesso', 'Taupe', 'Cream'].map(colorLabel), ['Azul pizarra', 'Celeste', 'Piedra', 'Topo', 'Crema']);
  assert.equal(colorLabel('Blu-Bordeaux'), 'Azul y burdeos');
  assert.match(colorHex('Blu-Bordeaux'), /^linear-gradient\(135deg, #22305A 50%, #5E1A24 50%\)$/, 'two-colour swatch');
  assert.equal(fixColorInName('Pantalón chino ligero light blu', 'Light blu', 'Trousers'), 'Pantalón chino ligero azul pizarra');
  assert.equal(fixColorInName('Pantalón chino azul', 'Blu', 'Trousers'), 'Pantalón chino azul', 'already Spanish');
  assert.equal(fixColorInName('Camisa denim', 'Denim', 'Shirt'), 'Camisa denim');
});

test('catalog refresh windows: 2 PM and 9 PM Panama (19:00 and 02:00 UTC)', () => {
  const at = (iso: string) => refreshWindow(Date.parse(iso));
  assert.equal(at('2026-12-13T18:59:59Z'), '2026-12-12T21');   // 1:59 PM: last night's 9 PM
  assert.equal(at('2026-12-13T19:00:00Z'), '2026-12-13T14');   // 2 PM
  assert.equal(at('2026-12-14T01:59:59Z'), '2026-12-13T14');   // 8:59 PM
  assert.equal(at('2026-12-14T02:00:00Z'), '2026-12-13T21');   // 9 PM
  assert.equal(at('2026-12-14T05:00:00Z'), '2026-12-13T21');   // midnight: still last night's
  assert.equal(at('2027-01-01T03:00:00Z'), '2026-12-31T21');   // across the year
  const seen = new Set<string>();
  for (let t = Date.parse('2026-12-13T05:00:00Z'); t < Date.parse('2026-12-14T05:00:00Z'); t += 600_000) seen.add(refreshWindow(t));
  assert.deepEqual([...seen], ['2026-12-12T21', '2026-12-13T14', '2026-12-13T21']);   // two refreshes a day
});

test('catalog rows survive the shared-cache packing unchanged, much smaller', () => {
  const rows = buildDemoRows();
  const packed = packRows({ rows, download: 'light' });
  assert.deepEqual(unpackRows(packed), { rows, download: 'light' });
  assert.ok(packed.length < JSON.stringify(rows).length / 3);
});
