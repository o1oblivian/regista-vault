import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cleanListing, createProductSource, parsePhotoReply, parseServiceProducts, type ProductSourceDeps } from './productSource';
import { OnlineSearchError, type OnlineProduct } from './upcItemDb';

const direct = (title: string): OnlineProduct => ({ id: 'direct', title, brand: '', model: '', categoryPath: '' });

function deps(overrides: Partial<ProductSourceDeps> = {}): ProductSourceDeps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    callService: null,
    direct: {
      search: async () => {
        calls.push('direct.search');
        return [direct('From direct')];
      },
      lookup: async () => {
        calls.push('direct.lookup');
        return direct('From direct');
      },
    },
    ...overrides,
  };
}

describe('parseServiceProducts', () => {
  it('keeps well-formed products and drops the rest', () => {
    const products = parseServiceProducts({
      products: [
        { id: '1', title: 'Sonos One', brand: 'Sonos', imageUrl: 'https://i.example.com/a.jpg' },
        { id: '2' },
        { title: 'No id' },
        { id: '3', title: 'Plain image', imageUrl: 'http://insecure.example.com/a.jpg' },
      ],
    });
    assert.deepEqual(products?.map((item) => item.id), ['1', '3']);
    assert.equal(products?.[1]?.imageUrl, undefined);
  });

  it('keeps a category and warranty from the catalog', () => {
    const products = parseServiceProducts({
      products: [{ id: '1', title: 'LG C1', brand: 'LG', category: 'tech', warrantyMonths: 12 }],
    });
    assert.equal(products?.[0]?.category, 'tech');
    assert.equal(products?.[0]?.warrantyMonths, 12);
  });

  it('is null when the body is not a product list', () => {
    assert.equal(parseServiceProducts({ error: 'rate_limited' }), null);
    assert.equal(parseServiceProducts(null), null);
  });

  it('decodes entities and drops shop text in every field the service sends', () => {
    const [item] = parseServiceProducts({
      products: [
        {
          id: '1',
          title: 'Dolce &amp; Gabbana Light Blue &ndash; Eau de Toilette | Perfume Online Shopping | Best Fragrances',
          brand: 'Dolce &amp; Gabbana',
          model: 'LB&#45;100',
          categoryPath: 'Beauty &gt; Fragrance',
          description: '<p>Women&#39;s &ndash; citrus &amp; cedar</p>',
        },
      ],
    }) ?? [];
    assert.equal(item?.title, 'Dolce & Gabbana Light Blue – Eau de Toilette');
    assert.equal(item?.brand, 'Dolce & Gabbana');
    assert.equal(item?.model, 'LB-100');
    assert.equal(item?.categoryPath, 'Beauty > Fragrance');
    assert.equal(item?.description, "Women's – citrus & cedar");
  });
});

describe('cleanListing', () => {
  it('cleans a listing that was cached or searched before entities were decoded', () => {
    const listing = cleanListing({
      id: '1',
      title: 'Men&#39;s Progrid Omni 9 &ndash; Running Shoes | Free Shipping',
      brand: 'Saucony &amp; Co',
      model: 'S101835',
      categoryPath: 'Shoes &gt; Running',
      description: 'Light &amp; cushioned',
      imageUrl: 'https://i.example.com/a.jpg',
    });
    assert.equal(listing.title, "Men's Progrid Omni 9 – Running Shoes");
    assert.equal(listing.brand, 'Saucony & Co');
    assert.equal(listing.categoryPath, 'Shoes > Running');
    assert.equal(listing.description, 'Light & cushioned');
    assert.equal(listing.imageUrl, 'https://i.example.com/a.jpg');
  });

  it('keeps the original title when cleaning would leave nothing', () => {
    assert.notEqual(cleanListing({ id: '1', title: 'Perfume Online Shopping', brand: '', model: '', categoryPath: '' }).title, '');
  });
});

describe('parsePhotoReply', () => {
  it('reads an https photo address, and nothing else', () => {
    assert.equal(parsePhotoReply({ photo: 'https://www.denon.com/perl-pro.png' }), 'https://www.denon.com/perl-pro.png');
    assert.equal(parsePhotoReply({ photo: null }), null);
    assert.equal(parsePhotoReply({ photo: 'http://www.denon.com/perl-pro.png' }), null);
    assert.equal(parsePhotoReply({ photo: 42 }), null);
    assert.equal(parsePhotoReply({ products: [] }), null);
    assert.equal(parsePhotoReply(null), null);
  });
});

describe('createProductSource', () => {
  it('goes straight to the direct lookup when no service is configured', async () => {
    const d = deps();
    const result = await createProductSource(d).search('sonos');
    assert.equal(result[0]?.title, 'From direct');
    assert.deepEqual(d.calls, ['direct.search']);
  });

  it('uses the service when it answers, and never touches the direct lookup', async () => {
    const d = deps({
      callService: async () => ({ ok: true, body: { products: [{ id: '1', title: 'From service' }] } }),
    });
    const result = await createProductSource(d).search('sonos');
    assert.equal(result[0]?.title, 'From service');
    assert.deepEqual(d.calls, []);
  });

  it('treats an empty service answer as an answer, not as a reason to fall back', async () => {
    const d = deps({ callService: async () => ({ ok: true, body: { products: [] } }) });
    assert.deepEqual(await createProductSource(d).search('zzzz'), []);
    assert.deepEqual(d.calls, []);
  });

  it('falls back when the service errors, answers nonsense, or throws', async () => {
    for (const callService of [
      async () => ({ ok: false as const, status: 502 }),
      async () => ({ ok: true as const, body: 'nope' }),
      async () => {
        throw new Error('boom');
      },
    ]) {
      const d = deps({ callService });
      assert.equal((await createProductSource(d).search('sonos'))[0]?.title, 'From direct');
    }
  });

  it('reports the direct lookup failure when both fail', async () => {
    const d = deps({
      callService: async () => ({ ok: false, status: null }),
      direct: {
        search: async () => {
          throw new OnlineSearchError('offline', 'down');
        },
        lookup: async () => null,
      },
    });
    await assert.rejects(createProductSource(d).search('sonos'), (error: OnlineSearchError) => error.reason === 'offline');
  });

  it('looks a barcode up through the service, and null means the service did not know it', async () => {
    const known = deps({ callService: async () => ({ ok: true, body: { products: [{ id: '1', title: 'Known' }] } }) });
    assert.equal((await createProductSource(known).lookup('012345678905'))?.title, 'Known');

    const unknown = deps({ callService: async () => ({ ok: true, body: { products: [] } }) });
    assert.equal(await createProductSource(unknown).lookup('012345678905'), null);
    assert.deepEqual(unknown.calls, []);
  });

  it('fills a missing barcode photo from the fallback and skips it when a photo is already there', async () => {
    const calls: string[] = [];
    const thin = createProductSource({
      callService: async () => ({ ok: true, body: { products: [{ id: '1', title: 'Known', brand: 'Acme' }] } }),
      direct: {
        search: async () => [],
        lookup: async () => {
          calls.push('direct');
          return null;
        },
      },
      fillBarcode: async () => {
        calls.push('fill');
        return {
          id: '1',
          title: 'Known',
          brand: '',
          model: 'X1',
          categoryPath: 'Pantry',
          imageUrl: 'https://cdn.example/full.jpg',
          description: 'Oat drink',
        };
      },
    });
    const found = await thin.lookup('012345678905');
    assert.equal(found?.brand, 'Acme');
    assert.equal(found?.model, 'X1');
    assert.equal(found?.imageUrl, 'https://cdn.example/full.jpg');
    assert.equal(found?.description, 'Oat drink');
    assert.deepEqual(calls, ['fill']);

    let filled = false;
    const ready = createProductSource({
      callService: async () => ({
        ok: true,
        body: { products: [{ id: '1', title: 'Known', brand: 'Acme', imageUrl: 'https://cdn.example/a.jpg' }] },
      }),
      direct: { search: async () => [], lookup: async () => null },
      fillBarcode: async () => {
        filled = true;
        return null;
      },
    });
    assert.equal((await ready.lookup('012345678905'))?.imageUrl, 'https://cdn.example/a.jpg');
    assert.equal(filled, false);
  });

  it('uses the fallback when the direct lookup fails, and still returns null when every catalog misses', async () => {
    const failed = createProductSource({
      callService: null,
      direct: {
        search: async () => [],
        lookup: async () => {
          throw new Error('down');
        },
      },
      fillBarcode: async () => ({ id: '1', title: 'From facts', brand: 'Acme', model: '', categoryPath: '' }),
    });
    assert.equal((await failed.lookup('012345678905'))?.title, 'From facts');

    const missed = createProductSource({
      callService: async () => ({ ok: true, body: { products: [] } }),
      direct: { search: async () => [], lookup: async () => null },
      fillBarcode: async () => null,
    });
    assert.equal(await missed.lookup('012345678905'), null);
  });

  describe('when the direct catalog cannot be asked', () => {
    const limited = () => {
      throw new OnlineSearchError('rate_limited', 'UPCitemdb allowance used up');
    };

    it('reports the failure instead of a false "not found" when the fallback knows nothing either', async () => {
      const source = createProductSource({
        callService: null,
        direct: { search: async () => [], lookup: async () => limited() },
        fillBarcode: async () => null,
      });
      await assert.rejects(source.lookup('9321001160571'), (error: OnlineSearchError) => error.reason === 'rate_limited');
    });

    it('reports the failure when the fallback itself breaks too', async () => {
      const source = createProductSource({
        callService: null,
        direct: { search: async () => [], lookup: async () => limited() },
        fillBarcode: async () => {
          throw new Error('Open Food Facts is down');
        },
      });
      await assert.rejects(source.lookup('9321001160571'), (error: OnlineSearchError) => error.reason === 'rate_limited');
    });

    it('returns the fallback’s product when it knows the code, whatever the direct catalog said', async () => {
      const source = createProductSource({
        callService: null,
        direct: { search: async () => [], lookup: async () => limited() },
        fillBarcode: async () => ({ id: '1', title: 'Heat Lamp', brand: 'HPM', model: '', categoryPath: '' }),
      });
      assert.equal((await source.lookup('9321001160571'))?.title, 'Heat Lamp');
    });

    it('rethrows at once when there is no fallback to try', async () => {
      const source = createProductSource({ callService: null, direct: { search: async () => [], lookup: async () => limited() } });
      await assert.rejects(source.lookup('9321001160571'), (error: OnlineSearchError) => error.reason === 'rate_limited');
    });

    it('still reports a plain miss as null when the direct catalog answered', async () => {
      const source = createProductSource({
        callService: null,
        direct: { search: async () => [], lookup: async () => null },
        fillBarcode: async () => null,
      });
      assert.equal(await source.lookup('9321001160571'), null);
    });
  });
});
