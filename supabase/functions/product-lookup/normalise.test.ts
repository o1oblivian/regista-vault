import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cacheKey, isBarcode, mergeProducts, normaliseQuery, parseOpenFoodFacts, parseUpcItems, type Product } from './normalise.ts';

const product = (id: string, title: string): Product => ({ id, title, brand: '', model: '', categoryPath: '' });

describe('parseUpcItems', () => {
  it('reads title, brand, model, category and a secure image', () => {
    const [first] = parseUpcItems({
      items: [
        {
          ean: '012345678905',
          title: '  Sonos   Era 300 ',
          brand: 'Sonos',
          model: 'E30G1',
          category: 'Electronics > Audio',
          images: ['http://a.example.com/x.jpg', 'https://b.example.com/y.jpg'],
        },
      ],
    });
    assert.equal(first?.title, 'Sonos Era 300');
    assert.equal(first?.model, 'E30G1');
    assert.equal(first?.imageUrl, 'https://b.example.com/y.jpg');
  });

  it('drops entries without a title or code, and tolerates junk', () => {
    assert.deepEqual(parseUpcItems({ items: [{ ean: '1' }, { title: 'No code' }, null, 7] }), []);
    assert.deepEqual(parseUpcItems(null), []);
  });
});

describe('parseOpenFoodFacts', () => {
  it('reads a found product and puts the first brand in front of the name', () => {
    const [found] = parseOpenFoodFacts({
      status: 1,
      code: '9300000000000',
      product: { product_name: 'Choc Malt', brands: 'Milo, Nestle', categories: 'Beverages', image_front_url: 'https://img.example.com/m.jpg' },
    });
    assert.equal(found?.title, 'Milo Choc Malt');
    assert.equal(found?.brand, 'Milo');
    assert.equal(found?.imageUrl, 'https://img.example.com/m.jpg');
  });

  it('does not repeat a brand the name already starts with', () => {
    const [found] = parseOpenFoodFacts({ status: 1, code: '1', product: { product_name: 'Milo Choc Malt', brands: 'Milo' } });
    assert.equal(found?.title, 'Milo Choc Malt');
  });

  it('returns nothing for an unknown barcode or an unreadable answer', () => {
    assert.deepEqual(parseOpenFoodFacts({ status: 0, code: '1', product: {} }), []);
    assert.deepEqual(parseOpenFoodFacts({ status: 1, code: '1', product: { product_name: '' } }), []);
    assert.deepEqual(parseOpenFoodFacts(null), []);
  });
});

describe('mergeProducts', () => {
  it('keeps provider order and drops repeats by code and by title', () => {
    const merged = mergeProducts([
      [product('1', 'Sonos One'), product('2', 'Sonos Era')],
      [product('1', 'Sonos One (again)'), product('3', 'sonos era')],
    ]);
    assert.deepEqual(merged.map((item) => item.id), ['1', '2']);
  });

  it('caps the list', () => {
    const many = Array.from({ length: 40 }, (_, index) => product(String(index), `Item ${index}`));
    assert.equal(mergeProducts([many]).length, 12);
  });
});

describe('cache keys', () => {
  it('treats spacing and case in a search as the same entry', () => {
    assert.equal(cacheKey('search', 'Sonos   ERA '), cacheKey('search', 'sonos era'));
    assert.equal(normaliseQuery('x'.repeat(200)).length, 80);
  });

  it('keeps barcodes as they are and apart from searches', () => {
    assert.equal(cacheKey('barcode', ' 012345678905 '), 'barcode:012345678905');
    assert.notEqual(cacheKey('barcode', '12345678'), cacheKey('search', '12345678'));
  });

  it('recognises barcodes by shape', () => {
    assert.equal(isBarcode('012345678905'), true);
    assert.equal(isBarcode('1234567'), false);
    assert.equal(isBarcode('sonos era'), false);
  });
});
