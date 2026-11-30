import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex, matchProducts, matchVariant, parseItemNumber, parseShopifySku, sizedImageUrl, type IfxVariantInfo, type ShopifyProduct } from '../src/lib/images/match';

const data = JSON.parse(readFileSync(new URL('../data/danjohn-shopify.json', import.meta.url), 'utf8')) as { products: ShopifyProduct[] };
const idx = buildIndex(data.products);
const v = (styleCode: string, color: string, size: string, itemNumber: string, upc = ''): IfxVariantInfo =>
  ({ productKey: `${styleCode}|${color}`, styleCode, color, size, itemNumber, upc });

test('parse SKUs and item numbers', () => {
  assert.deepEqual(parseShopifySku('XUOI03-2677-PSWBLU'), { style: 'XUOI03-2677', fabric: 'PSW', colour: 'BLU' });
  assert.deepEqual(parseItemNumber('CONC11-1101-YIWBIANCO37', '37'), { style: 'CONC11-1101', fabric: 'YIW', colour: 'BIANCO', base: 'CONC11-1101-YIWBIANCO' });
  assert.equal(parseItemNumber('XUTI03-2014-PSWPANNA3XL', '3XL')!.colour, 'PANNA');
  assert.equal(parseItemNumber('XUTH02-6227-DTXTURCHESESCUROXXL', 'XXL')!.colour, 'TURCHESESCURO');
  assert.equal(parseItemNumber('CONU03-8201-ABCMORO105', '105')!.colour, 'MORO');
});

test('real export: exact SKU match for a shirt we stock', () => {
  const m = matchVariant(v('CONC11-1101', 'Bianco', '37', 'CONC11-1101-YIWBIANCO37'), idx);
  assert.ok(m, 'CONC11-1101 white is in the Dan John export');
  assert.ok(['sku', 'season', 'colour'].includes(m!.tier));
  assert.ok(m!.product.images.length > 0);
});

test('real export: season letter differs (XUT… ↔ XUO…/XUN…)', () => {
  const sku = data.products.find(p => p.sku.startsWith('XUOM54-1428-'))!;
  const parsed = parseShopifySku(sku.sku)!;
  const ours = `XUTM54-1428-${parsed.fabric}${parsed.colour}L`;
  const m = matchVariant(v('XUTM54-1428', parsed.colour, 'L', ours), idx);
  assert.equal(m?.tier, 'season');
  assert.equal(m?.product.handle, sku.handle);
});

test('barcode beats everything; products pick the best tier', () => {
  const p = data.products.find(x => x.barcodes.length && x.images.length)!;
  const res = matchProducts([
    v('ZZZ', 'Nero', 'M', 'ZZZ00-0000-ABCNEROM', p.barcodes[0]),
    v('ZZZ', 'Nero', 'L', 'ZZZ00-0000-ABCNEROL'),
  ], idx);
  assert.equal(res.get('ZZZ|Nero')?.tier, 'barcode');
  assert.equal(res.get('ZZZ|Nero')?.product.handle, p.handle);
  assert.equal(matchVariant(v('NOPE11-0000', 'Nero', '44', 'NOPE11-0000-XXXNERO44'), idx), null);
});

test('Shopify images are requested at 1200px', () => {
  assert.equal(sizedImageUrl('https://cdn.shopify.com/s/files/a.jpg?v=1'), 'https://cdn.shopify.com/s/files/a.jpg?v=1&width=1200');
  assert.equal(sizedImageUrl('https://example.com/a.jpg'), 'https://example.com/a.jpg');
});

test('fabric aliases: CONG50-R300 black finds Dan John\'s CONG50-R330 black jacket', () => {
  const m = matchVariant(v('CONG50-R300', 'NERO', '50', 'CONG50-R300-JTENERO50'), idx);
  assert.ok(m);
  assert.match(m!.product.title, /doppiopetto nera/i);
  assert.equal(matchVariant(v('CONG50-R300', 'ROSA', '50', 'CONG50-R300-JTEROSA50'), idx), null);
});
