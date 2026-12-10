import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createProductSource, parsePhotoReply, parseServiceProducts, type ProductSourceDeps } from './productSource';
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
});
