import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { AssetCategory } from '@/types/asset';

import { estimateResale } from './resale';
import { defaultListing, listingGaps, listingMessage, listingRegion, marketplacesFor, type ListingDraft, type MarketplaceId } from './listing';

function site(region: 'AU' | 'US' | 'GB' | 'OTHER', id: MarketplaceId, category: AssetCategory = 'appliances') {
  const found = marketplacesFor(region, category).find((entry) => entry.id === id);
  if (!found) throw new Error(`${id} is not offered`);
  return found;
}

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

describe('marketplace list', () => {
  it('defaults to Australia and follows the currency', () => {
    assert.equal(listingRegion(undefined), 'AU');
    assert.equal(listingRegion(''), 'AU');
    assert.equal(listingRegion('AUD'), 'AU');
    assert.equal(listingRegion('USD'), 'US');
    assert.equal(listingRegion('GBP'), 'GB');
    assert.equal(listingRegion('EUR'), 'OTHER');
  });

  it('offers the Australian sites, and adds Grays only for commercial or industrial gear', () => {
    assert.deepEqual(
      marketplacesFor('AU', 'appliances').map((entry) => entry.name),
      ['Facebook Marketplace', 'eBay Australia', 'Gumtree'],
    );
    assert.deepEqual(
      marketplacesFor('AU', 'vehicles').map((entry) => entry.name),
      ['Facebook Marketplace', 'eBay Australia', 'Gumtree', 'Grays'],
    );
    assert.equal(marketplacesFor('AU', 'footwear').some((entry) => entry.id === 'grays'), false);
  });

  it('offers the United States, the United Kingdom, and a short list everywhere else', () => {
    assert.deepEqual(
      marketplacesFor('US', 'tech').map((entry) => entry.name),
      ['Facebook Marketplace', 'eBay', 'Craigslist', 'Mercari'],
    );
    assert.deepEqual(
      marketplacesFor('GB', 'tech').map((entry) => entry.name),
      ['eBay UK', 'Facebook Marketplace', 'Gumtree'],
    );
    assert.deepEqual(
      marketplacesFor('OTHER', 'machinery').map((entry) => entry.name),
      ['Facebook Marketplace', 'eBay'],
    );
    assert.equal(marketplacesFor('US', 'footwear').some((entry) => entry.name === 'Depop'), false);
  });
});

describe('listing requirements', () => {
  it('blocks eBay until the photo, condition, brand, postcode and description are in place', () => {
    const gaps = listingGaps(site('AU', 'ebay'), { ...blender, photoUrl: '', brand: '' }, ready({ condition: '', postcode: '', description: 'Short' }), 0);
    assert.ok(gaps.some((gap) => gap.includes('photo')));
    assert.ok(gaps.some((gap) => gap.includes('price')));
    assert.ok(gaps.some((gap) => gap.includes('condition')));
    assert.ok(gaps.some((gap) => gap.includes('brand')));
    assert.ok(gaps.some((gap) => gap.includes('postcode')));
    assert.ok(gaps.some((gap) => gap.includes('description')));
  });

  it('lets a complete eBay listing through and still rejects a title that is too long', () => {
    assert.deepEqual(listingGaps(site('AU', 'ebay'), blender, ready(), 420), []);
    assert.ok(listingGaps(site('AU', 'ebay'), blender, ready({ title: 'N'.repeat(81) }), 420).some((gap) => gap.includes('80')));
  });

  it('asks Facebook and Gumtree for a place, and caps a Gumtree title at 50 characters', () => {
    assert.ok(listingGaps(site('AU', 'facebook'), blender, ready({ place: '' }), 420).some((gap) => gap.includes('suburb')));
    assert.ok(listingGaps(site('AU', 'gumtree'), blender, ready({ title: 'N'.repeat(51) }), 420).some((gap) => gap.includes('50')));
  });

  it('uses a ZIP code in the United States and a postcode in the United Kingdom', () => {
    assert.ok(listingGaps(site('US', 'ebay'), blender, ready({ postcode: '2000' }), 420).some((gap) => gap.includes('ZIP')));
    assert.deepEqual(listingGaps(site('US', 'ebay'), blender, ready({ postcode: '94107' }), 420), []);
    assert.deepEqual(listingGaps(site('GB', 'ebay'), blender, ready({ postcode: 'SW1A 1AA' }), 420), []);
  });

  it('rejects a description that contains an email', () => {
    assert.ok(
      listingGaps(site('AU', 'ebay'), blender, ready({ description: 'Email me at seller@example.com for details.' }), 420).some(
        (gap) => gap.includes('email'),
      ),
    );
  });

  it('builds a share message from the draft and a default title from the item', () => {
    assert.match(listingMessage(ready(), '$420'), /Ninja BlendBoss/);
    assert.match(listingMessage(ready(), '$420'), /Condition: Used/);
    assert.equal(defaultListing(blender).title, 'Ninja DB351SDANZ');
    assert.match(defaultListing(blender).description, /Serial R13X3099F3A4/);
    assert.equal(defaultListing(blender).place, '');
  });
});
