import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { estimateResale } from './resale';
import { defaultListing, listingGaps, listingMessage, type ListingDraft } from './listing';

const blender = {
  brand: 'Ninja',
  modelNumber: 'DB351SDANZ',
  name: 'BlendBoss',
  category: 'appliances' as const,
  purchasePrice: 1000,
  purchaseDate: '2026-12-06',
  location: 'Kitchen',
  serialNumber: 'R13X3099F3A4',
  photoUrl: 'file://photo.jpg',
  specs: {},
};

function ready(overrides: Partial<ListingDraft> = {}): ListingDraft {
  return {
    title: 'Ninja BlendBoss',
    description: 'Ninja BlendBoss in working order. Model DB351SDANZ.',
    condition: 'used',
    postcode: '2000',
    place: 'Sydney',
    ...overrides,
  };
}

describe('estimated resale', () => {
  it('starts an appliance at a share of the price paid, and floors it as it ages', () => {
    assert.equal(estimateResale(blender, '2026-12-06'), 420);
    assert.equal(estimateResale({ ...blender, purchaseDate: '2016-12-06' }, '2026-12-06'), 100);
  });

  it('holds a watch higher than an appliance of the same age and price', () => {
    const watch = { ...blender, category: 'watches' as const, purchasePrice: 10000, purchaseDate: '2016-12-06' };
    assert.equal(estimateResale(watch, '2026-12-06'), 7000);
  });

  it('returns nothing when no price was paid', () => {
    assert.equal(estimateResale({ ...blender, purchasePrice: 0 }, '2026-12-06'), 0);
  });
});

describe('listing requirements', () => {
  it('blocks eBay until the photo, condition, brand, postcode and description are in place', () => {
    const gaps = listingGaps('ebay', { ...blender, photoUrl: '', brand: '' }, ready({ condition: '', postcode: '', description: 'Short' }), 0);
    assert.ok(gaps.some((gap) => gap.includes('photo')));
    assert.ok(gaps.some((gap) => gap.includes('price')));
    assert.ok(gaps.some((gap) => gap.includes('condition')));
    assert.ok(gaps.some((gap) => gap.includes('brand')));
    assert.ok(gaps.some((gap) => gap.includes('postcode')));
    assert.ok(gaps.some((gap) => gap.includes('description')));
  });

  it('lets a complete eBay listing through and still rejects a title that is too long', () => {
    assert.deepEqual(listingGaps('ebay', blender, ready(), 420), []);
    assert.ok(listingGaps('ebay', blender, ready({ title: 'N'.repeat(81) }), 420).some((gap) => gap.includes('80')));
  });

  it('asks Facebook and Gumtree for a place, and caps a Gumtree title at 50 characters', () => {
    assert.ok(listingGaps('facebook', blender, ready({ place: '' }), 420).some((gap) => gap.includes('suburb')));
    assert.ok(listingGaps('gumtree', blender, ready({ title: 'N'.repeat(51) }), 420).some((gap) => gap.includes('50')));
  });

  it('asks Depop for a size on footwear and rejects a description that contains an email', () => {
    const shoe = { ...blender, category: 'footwear' as const };
    assert.ok(listingGaps('depop', shoe, ready(), 420).some((gap) => gap.includes('size')));
    assert.deepEqual(listingGaps('depop', shoe, ready({ description: 'Ninja runners, size 10, worn twice.' }), 420), []);
    assert.ok(listingGaps('ebay', blender, ready({ description: 'Email me at seller@example.com for details.' }), 420).some((gap) => gap.includes('email')));
  });

  it('builds a share message from the draft and a default title from the item', () => {
    assert.match(listingMessage(ready(), '$420'), /Ninja BlendBoss/);
    assert.match(listingMessage(ready(), '$420'), /Condition: Used/);
    assert.equal(defaultListing(blender).title, 'Ninja DB351SDANZ');
    assert.match(defaultListing(blender).description, /Serial R13X3099F3A4/);
  });
});
