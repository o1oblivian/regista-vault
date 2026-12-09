import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cacheKey, isBarcode, mergeProducts, normaliseQuery, parseOpenFacts, parseUpcItems, type Product } from './normalise.ts';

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

  it('prefers the full image and keeps a description', () => {
    const [first] = parseUpcItems({
      items: [
        {
          ean: '1',
          title: 'A',
          description: 'A quiet speaker.',
          images: ['https://cdn.example/thumb/a.jpg', 'https://cdn.example/a.jpg'],
        },
      ],
    });
    assert.equal(first?.imageUrl, 'https://cdn.example/a.jpg');
    assert.equal(first?.description, 'A quiet speaker.');
  });

  it('drops entries without a title or code, and tolerates junk', () => {
    assert.deepEqual(parseUpcItems({ items: [{ ean: '1' }, { title: 'No code' }, null, 7] }), []);
    assert.deepEqual(parseUpcItems(null), []);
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

  it('lets a later catalog fill a missing photo on the same barcode', () => {
    const merged = mergeProducts([
      [{ ...product('1', 'Oat drink'), brand: 'Acme' }],
      [{ ...product('1', 'Oat drink'), imageUrl: 'https://cdn.example/full.jpg', description: 'Carton' }],
    ]);
    assert.deepEqual(merged.map((item) => item.id), ['1']);
    assert.equal(merged[0]?.brand, 'Acme');
    assert.equal(merged[0]?.imageUrl, 'https://cdn.example/full.jpg');
    assert.equal(merged[0]?.description, 'Carton');
  });

  it('caps the list', () => {
    const many = Array.from({ length: 40 }, (_, index) => product(String(index), `Item ${index}`));
    assert.equal(mergeProducts([many]).length, 12);
  });
});

describe('parseOpenFacts', () => {
  it('reads the name, brand and the larger photo, and ignores a miss', () => {
    const parsed = parseOpenFacts({
      status: 1,
      product: {
        code: '3017620422003',
        product_name: 'Nutella',
        brands: 'Ferrero, Nutella',
        categories: 'Spreads, Breakfast',
        generic_name: 'Hazelnut spread',
        image_url: 'https://images.openfoodfacts.org/images/products/x/front_en.100.jpg',
        image_front_url: 'https://images.openfoodfacts.org/images/products/x/front_en.jpg',
      },
    });
    assert.equal(parsed?.title, 'Nutella');
    assert.equal(parsed?.brand, 'Ferrero');
    assert.equal(parsed?.categoryPath, 'Spreads');
    assert.equal(parsed?.description, 'Hazelnut spread');
    assert.equal(parsed?.imageUrl, 'https://images.openfoodfacts.org/images/products/x/front_en.jpg');
    assert.equal(parseOpenFacts({ status: 0, product: { code: '1', product_name: 'Nope' } }), null);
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
