import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ASSET_CATEGORIES, BUSINESS_CATEGORY_IDS, PERSONAL_CATEGORY_IDS } from '@/types/asset';

import { labelImage } from './labelImage';
import { pickSuggestedName, productQuery, queryFromName } from './productName';
import { suggestCategory, suggestItemName } from './suggestCategory';

describe('suggestCategory', () => {
  it('maps a photo label or a typed name onto the household category', () => {
    assert.equal(suggestCategory('Laptop', PERSONAL_CATEGORY_IDS), 'tech');
    assert.equal(suggestCategory('a camera on the table', PERSONAL_CATEGORY_IDS), 'cameras');
    assert.equal(suggestCategory('headphones', PERSONAL_CATEGORY_IDS), 'audio');
    assert.equal(suggestCategory('bluetooth speaker', PERSONAL_CATEGORY_IDS), 'audio');
    assert.equal(suggestCategory('garden floodlight', PERSONAL_CATEGORY_IDS), 'outdoor');
    assert.equal(suggestCategory('MacBook Pro 14', PERSONAL_CATEGORY_IDS), 'tech');
  });

  it('does not treat a name like Work top as a category', () => {
    assert.equal(suggestCategory('Work top', ASSET_CATEGORIES), null);
    assert.equal(suggestCategory('', ASSET_CATEGORIES), null);
  });

  it('uses the commercial stand-in when the household category is not on offer', () => {
    assert.equal(suggestCategory('laptop', BUSINESS_CATEGORY_IDS), 'it');
    assert.equal(suggestCategory('laptop', ['watches']), null);
  });
});

describe('suggestItemName', () => {
  it('names a known item and skips a vague label', () => {
    assert.equal(suggestItemName(['Laptop', 'Electronic device']), 'Laptop');
    assert.equal(suggestItemName(['Electronic device', 'Gadget']), null);
    assert.equal(suggestItemName([]), null);
  });
});

describe('product lookup query', () => {
  it('searches a brand and model, and skips a generic label', () => {
    assert.equal(productQuery({ brand: 'Sony', modelNumber: 'WH-1000XM5' }, []), 'Sony WH-1000XM5');
    assert.equal(productQuery(null, ['Laptop']), null);
    assert.equal(productQuery({ brand: 'Sony' }, ['Headphones']), 'Sony Headphones');
  });

  it('looks up a specific typed name and leaves Work top alone', () => {
    assert.equal(queryFromName('MacBook Pro'), 'MacBook Pro');
    assert.equal(queryFromName('Work top'), null);
    assert.equal(queryFromName('laptop'), null);
  });

  it('takes the first real title and nothing from an empty lookup', () => {
    assert.equal(pickSuggestedName([{ title: '  Sony WH-1000XM5  ' }, { title: 'Case' }]), 'Sony WH-1000XM5');
    assert.equal(pickSuggestedName([]), null);
    assert.equal(pickSuggestedName([{ title: 'HP' }]), null);
  });
});

describe('labelImage', () => {
  it('keeps confident labels and drops a failure or a weak one', async () => {
    const labels = await labelImage('file://a', async () => [
      { text: 'Laptop', confidence: 0.9 },
      { text: 'Indoor', confidence: 0.4 },
      { text: '  ', confidence: 0.99 },
    ]);
    assert.deepEqual(labels, ['Laptop']);
    assert.deepEqual(await labelImage('file://a', async () => Promise.reject(new Error('down'))), []);
    assert.deepEqual(await labelImage('file://a', null), []);
    assert.deepEqual(await labelImage('  ', async () => [{ text: 'Laptop', confidence: 1 }]), []);
  });
});
