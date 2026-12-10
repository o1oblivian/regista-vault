import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { onlineProductToSpec } from './onlineProductToSpec';
import {
  OnlineSearchError,
  buildLookupUrl,
  buildSearchUrl,
  lookupBarcode,
  parseUpcItems,
  searchProductsOnline,
  type OnlineProduct,
} from './upcItemDb';

const product = (overrides: Partial<OnlineProduct> = {}): OnlineProduct => ({
  id: '012345678905',
  title: 'Sonos Era 300 Wireless Speaker',
  brand: 'Sonos',
  model: 'E30G1',
  categoryPath: 'Electronics > Audio > Speakers',
  imageUrl: 'https://images.example.com/era300.jpg',
  ...overrides,
});

function respond(status: number, body: unknown) {
  return async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
}

describe('parseUpcItems', () => {
  it('keeps title, brand, model and a secure image, and ignores prices', () => {
    const [first] = parseUpcItems({
      items: [
        {
          ean: '0123',
          title: '  Breville   the Super Q  ',
          brand: 'Breville',
          model: 'BBL920',
          category: 'Kitchen > Blenders',
          images: ['http://insecure.example.com/a.jpg', 'https://secure.example.com/a.jpg'],
          lowest_recorded_price: 399,
        },
      ],
    });
    assert.deepEqual(first, {
      id: '0123',
      title: 'Breville the Super Q',
      brand: 'Breville',
      model: 'BBL920',
      categoryPath: 'Kitchen > Blenders',
      imageUrl: 'https://secure.example.com/a.jpg',
    });
  });

  it('prefers a full product image over a thumbnail and keeps a description', () => {
    const [first] = parseUpcItems({
      items: [
        {
          ean: '1',
          title: 'A',
          description: '  A quiet speaker.  ',
          images: ['https://cdn.example/thumb/a.jpg', 'https://cdn.example/a.jpg'],
        },
      ],
    });
    assert.equal(first?.imageUrl, 'https://cdn.example/a.jpg');
    assert.equal(first?.description, 'A quiet speaker.');
  });

  it('leaves the image out when only insecure ones exist', () => {
    const [first] = parseUpcItems({ items: [{ ean: '1', title: 'A', images: ['http://a.example.com/x.jpg'] }] });
    assert.equal(first?.imageUrl, undefined);
  });

  it('drops items without a title or barcode, merges repeats, and tolerates junk', () => {
    const products = parseUpcItems({
      items: [{ ean: '1', title: 'One' }, { ean: '1', title: 'One again' }, { ean: '2' }, { title: 'No code' }, null, 7],
    });
    assert.deepEqual(products.map((item) => item.id), ['1']);
    assert.deepEqual(parseUpcItems(null), []);
    assert.deepEqual(parseUpcItems({ items: 'nope' }), []);
  });

  it('caps the number of results', () => {
    const items = Array.from({ length: 40 }, (_, index) => ({ ean: String(index + 1), title: `Item ${index}` }));
    assert.equal(parseUpcItems({ items }).length, 12);
  });
});

describe('lookupBarcode', () => {
  it('builds an encoded trial lookup URL', () => {
    assert.equal(buildLookupUrl(' 0123 '), 'https://api.upcitemdb.com/prod/trial/lookup?upc=0123');
  });

  it('returns the product for a known code, and null for an unknown one', async () => {
    const found = await lookupBarcode('1', respond(200, { code: 'OK', items: [{ ean: '1', title: 'Sonos One' }] }));
    assert.equal(found?.title, 'Sonos One');
    assert.equal(await lookupBarcode('2', respond(200, { code: 'OK', items: [] })), null);
    assert.equal(await lookupBarcode('3', respond(404, {})), null);
  });

  it('still reports a rate limit as an error rather than as an unknown code', async () => {
    await assert.rejects(lookupBarcode('1', respond(429, {})), (error: OnlineSearchError) => error.reason === 'rate_limited');
  });
});

describe('searchProductsOnline', () => {
  it('builds an encoded trial search URL', () => {
    const url = buildSearchUrl(' sonos era & 300 ');
    assert.ok(url.startsWith('https://api.upcitemdb.com/prod/trial/search?s=sonos%20era%20%26%20300'));
  });

  it('returns the parsed products on success', async () => {
    const result = await searchProductsOnline('sonos', respond(200, { code: 'OK', items: [{ ean: '1', title: 'Sonos One' }] }));
    assert.equal(result.length, 1);
  });

  it('returns an empty list when nothing matches', async () => {
    assert.deepEqual(await searchProductsOnline('zzzz', respond(200, { code: 'OK', items: [] })), []);
  });

  it('reports the daily limit for a 429 and for an EXCEED_LIMIT body', async () => {
    await assert.rejects(searchProductsOnline('a', respond(429, {})), (error: OnlineSearchError) => error.reason === 'rate_limited');
    await assert.rejects(
      searchProductsOnline('a', respond(200, { code: 'EXCEED_LIMIT' })),
      (error: OnlineSearchError) => error.reason === 'rate_limited'
    );
  });

  it('reports offline when the request cannot be made', async () => {
    const failing = async () => {
      throw new TypeError('Network request failed');
    };
    await assert.rejects(searchProductsOnline('a', failing), (error: OnlineSearchError) => error.reason === 'offline');
  });

  it('reports a timeout when the request is aborted', async () => {
    const hanging = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    await assert.rejects(searchProductsOnline('a', hanging, 20), (error: OnlineSearchError) => error.reason === 'timeout');
  });

  it('reports unavailable for server errors and unreadable bodies', async () => {
    await assert.rejects(searchProductsOnline('a', respond(500, {})), (error: OnlineSearchError) => error.reason === 'unavailable');
    const unreadable = async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('bad json');
      },
    });
    await assert.rejects(searchProductsOnline('a', unreadable), (error: OnlineSearchError) => error.reason === 'unavailable');
  });
});

describe('onlineProductToSpec', () => {
  it('uses the result for identity and the category rules for warranty and service', () => {
    const spec = onlineProductToSpec(product());
    assert.equal(spec.id, 'online-012345678905');
    assert.equal(spec.brand, 'Sonos');
    assert.equal(spec.modelName, 'Era 300 Wireless Speaker');
    assert.equal(spec.defaultRefNumber, 'E30G1');
    assert.equal(spec.imageUrl, 'https://images.example.com/era300.jpg');
    assert.equal(spec.category, 'audio');
    assert.ok(spec.warrantyMonths > 0);
    assert.ok(spec.maintenanceSchedule.intervalDays > 0);
  });

  it('reads furniture from the title', () => {
    const spec = onlineProductToSpec(
      product({ title: 'Acme 3 Seater Fabric Sofa', brand: 'Acme', model: '', categoryPath: '', imageUrl: undefined })
    );
    assert.equal(spec.category, 'furniture');
    assert.equal(spec.defaultRefNumber, 'Not specified');
  });

  it('uses the category picture for a product with no photo, and marks it as a stand-in', () => {
    const without = onlineProductToSpec(product({ title: 'Acme 3 Seater Fabric Sofa', brand: 'Acme', imageUrl: undefined }));
    assert.ok(without.imageUrl.startsWith('https://'));
    assert.equal(without.imageIsStandIn, true);
    const withPhoto = onlineProductToSpec(product({ title: 'Acme 3 Seater Fabric Sofa', brand: 'Acme', imageUrl: 'https://images.example.com/sofa.jpg' }));
    assert.equal(withPhoto.imageUrl, 'https://images.example.com/sofa.jpg');
    assert.equal(withPhoto.imageIsStandIn, undefined);
  });

  it('has no photo and no stand-in flag for a category with no suitable picture', () => {
    const spec = onlineProductToSpec(product({ title: 'Acme Leather Sneakers', brand: 'Acme', categoryPath: '', imageUrl: undefined }));
    assert.equal(spec.category, 'footwear');
    assert.equal(spec.imageUrl, '');
    assert.notEqual(spec.imageIsStandIn, true);
  });

  it('falls back to the category trail when the title has no cue', () => {
    const spec = onlineProductToSpec(
      product({ title: 'Acme Aura 9', brand: 'Acme', categoryPath: 'Home > Kitchen > Blenders' })
    );
    assert.equal(spec.category, 'appliances');
  });

  it('uses the live search category when the title has no cue, and ignores one that is not a category', () => {
    const named = onlineProductToSpec(
      product({ title: 'Northwind Unit 4', brand: 'Northwind', categoryPath: '', category: 'appliances', warrantyMonths: 24 })
    );
    assert.equal(named.category, 'appliances');
    assert.equal(named.warrantyMonths, 24);

    const invalid = onlineProductToSpec(
      product({ title: 'Northwind Unit 4', brand: 'Northwind', categoryPath: '', category: 'not-a-category' })
    );
    assert.ok(invalid.maintenanceSchedule.intervalDays > 0);
  });

  it('works without a brand', () => {
    const spec = onlineProductToSpec(product({ brand: '', title: 'Mystery Microwave 900W' }));
    assert.equal(spec.category, 'appliances');
    assert.ok(spec.brand.length > 0);
  });
});
