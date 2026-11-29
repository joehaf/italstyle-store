import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, collectionView, searchProducts, type CatalogRows } from '../src/lib/catalog';
import { displayName, colorLabel } from '../src/lib/naming';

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

test('preview: drafts and photo-less products show; hidden and price 0 never; sold out only by URL', () => {
  const c = buildCatalog(rows(true), 'supabase');
  assert.deepEqual(c.products.map(p => p.slug).sort(), ['draft', 'pub-nophoto', 'pub-photo', 'soldout']);
  const listed = collectionView(c, 'camisas')!.products.map(p => p.slug).sort();
  assert.deepEqual(listed, ['draft', 'pub-nophoto', 'pub-photo'], 'sold-out pages exist but are not listed');
  const draft = c.products.find(p => p.slug === 'draft')!;
  assert.equal(draft.name, 'Camisa blanca');
  assert.deepEqual(draft.swatches.map(s => s.label).sort(), ['Blanco', 'Celeste', 'Rosa'], 'colours of the same style');
  assert.equal(draft.sizes[0].atStore, true);
  assert.deepEqual(searchProducts(c, 'camisa CELESTE').map(p => p.slug), ['pub-photo']);
});
