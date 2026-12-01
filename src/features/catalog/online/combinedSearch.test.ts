import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createCombinedSearch } from './combinedSearch';
import { OnlineSearchError, type OnlineProduct } from './upcItemDb';
import { buildWikipediaUrl, parseWikipediaPages, searchWikipedia } from './wikipediaSearch';

function product(id: string, title: string): OnlineProduct {
  return { id, title, brand: '', model: '', categoryPath: '' };
}

describe('combined search', () => {
  it('puts barcode results first and adds Wikipedia results without repeats', async () => {
    const search = createCombinedSearch({
      barcodes: async () => [product('1', 'Ninja Blender')],
      wikipedia: async () => [product('wiki:1', 'Ninja blender'), product('wiki:2', 'Blender')],
    });
    assert.deepEqual((await search('ninja')).map((p) => p.id), ['1', 'wiki:2']);
  });

  it('still answers from Wikipedia when the barcode service is rate limited, then pauses it', async () => {
    let calls = 0;
    let clock = 0;
    const search = createCombinedSearch({
      barcodes: async () => {
        calls += 1;
        throw new OnlineSearchError('rate_limited', 'limit');
      },
      wikipedia: async () => [product('wiki:9', 'Porsche Macan')],
      now: () => clock,
    });
    assert.equal((await search('porsche macan'))[0]?.title, 'Porsche Macan');
    assert.equal((await search('porsche macan s'))[0]?.title, 'Porsche Macan');
    assert.equal(calls, 1, 'the second search must not ask the limited service');
    clock = 61_000;
    await search('again');
    assert.equal(calls, 2);
  });

  it('reports the failure only when nothing at all was found', async () => {
    const limited = createCombinedSearch({
      barcodes: async () => {
        throw new OnlineSearchError('rate_limited', 'limit');
      },
      wikipedia: async () => [],
    });
    await assert.rejects(limited('x'), (e: OnlineSearchError) => e.reason === 'rate_limited');

    const offline = createCombinedSearch({
      barcodes: async () => {
        throw new OnlineSearchError('unavailable', 'down');
      },
      wikipedia: async () => {
        throw new OnlineSearchError('offline', 'no network');
      },
    });
    await assert.rejects(offline('x'), (e: OnlineSearchError) => e.reason === 'offline');

    const empty = createCombinedSearch({ barcodes: async () => [], wikipedia: async () => [] });
    assert.deepEqual(await empty('zzz'), []);
  });
});

describe('wikipedia search', () => {
  const body = {
    query: {
      pages: [
        { pageid: 1, index: 2, title: 'Rolex Submariner', description: 'Line of sports watches by Rolex', thumbnail: { source: 'https://upload.wikimedia.org/a.jpg' } },
        { pageid: 2, index: 1, title: 'Steve McQueen', description: 'American actor (1930–1980)' },
        { pageid: 3, index: 3, title: 'Submariner', description: 'Topics referred to by the same term' },
        { pageid: 4, index: 4, title: 'Rolex', description: 'Swiss watch designer', thumbnail: { source: 'https://upload.wikimedia.org/Logo_da_Rolex.png' } },
        { pageid: 5, index: 5, title: 'List of watches', description: 'List' },
      ],
    },
  };

  it('keeps products, drops people, disambiguation and lists, and refuses logos as photos', () => {
    const products = parseWikipediaPages(body);
    assert.deepEqual(products.map((p) => p.title), ['Rolex Submariner', 'Rolex']);
    assert.equal(products[0]?.imageUrl, 'https://upload.wikimedia.org/a.jpg');
    assert.equal(products[1]?.imageUrl, undefined);
    assert.equal(products[0]?.id, 'wiki:1');
  });

  it('builds an encoded url', () => {
    assert.match(buildWikipediaUrl('porsche macan s'), /gsrsearch=porsche%20macan%20s/);
  });

  it('falls back to the spelling suggestion when the first search is empty', async () => {
    const urls: string[] = [];
    const fetchImpl = async (url: string) => {
      urls.push(url);
      const json = url.includes('srinfo=suggestion')
        ? { query: { searchinfo: { suggestion: 'porsche macan' } } }
        : url.includes('gsrsearch=porsche%20macan') && !url.includes('porche')
          ? body
          : { query: {} };
      return { ok: true, status: 200, json: async () => json };
    };
    const products = await searchWikipedia('porche macan', fetchImpl);
    assert.equal(products[0]?.title, 'Rolex Submariner');
    assert.equal(urls.length, 3);
  });
});
