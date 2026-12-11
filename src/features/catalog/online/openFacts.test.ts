import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { lookupOpenFacts, parseOpenFactsBody } from './openFacts';

describe('open facts', () => {
  it('reads a name, brand and the larger photo, and ignores a miss', () => {
    const parsed = parseOpenFactsBody({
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
    assert.equal(parsed?.imageUrl, 'https://images.openfoodfacts.org/images/products/x/front_en.jpg');
    assert.equal(parseOpenFactsBody({ status: 0 }), null);
  });

  it('asks every catalog at once when the first has no photo, and skips codes that are not barcodes', async () => {
    const urls: string[] = [];
    const product = await lookupOpenFacts('3017620422003', async (url) => {
      urls.push(url);
      if (url.includes('openfoodfacts')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: 1, product: { code: '3017620422003', product_name: 'Nutella', brands: 'Ferrero' } }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 1,
          product: {
            code: '3017620422003',
            product_name: 'Nutella',
            image_front_url: 'https://images.openfoodfacts.org/images/products/x/front_en.jpg',
          },
        }),
      };
    });
    assert.equal(product?.brand, 'Ferrero');
    assert.equal(product?.imageUrl, 'https://images.openfoodfacts.org/images/products/x/front_en.jpg');
    assert.equal(urls.length, 3);

    let calls = 0;
    const skipped = await lookupOpenFacts('not-a-code', async () => {
      calls += 1;
      return { ok: false, status: 500, json: async () => null };
    });
    assert.equal(skipped, null);
    assert.equal(calls, 0);
  });
});
