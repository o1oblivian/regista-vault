import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ASSET_CATEGORIES, BUSINESS_CATEGORY_IDS, PERSONAL_CATEGORY_IDS } from '@/types/asset';

import {
  BUSINESS_CATEGORIES,
  CATEGORY_LABELS,
  PERSONAL_CATEGORIES,
  categoriesInDeck,
  deckOf,
} from '../assets/categories';
import {
  categoryAllowed,
  categoryChoices,
  decksFor,
  ledgerForTier,
  parseAccountType,
  recordChoices,
} from './accountType';

describe('account type', () => {
  it('reads a stored value, and falls back to personal for anything else', () => {
    assert.equal(parseAccountType('business'), 'business');
    assert.equal(parseAccountType('dual'), 'dual');
    assert.equal(parseAccountType('nonsense'), 'personal');
    assert.equal(parseAccountType(undefined), 'personal');
  });

  it('offers one deck, and a saved both does not open the other list', () => {
    assert.deepEqual(decksFor('personal'), ['personal']);
    assert.deepEqual(decksFor('business'), ['business']);
    assert.deepEqual(decksFor('dual'), ['personal']);
  });
});

describe('ledger for a plan', () => {
  it('keeps a residential plan, and no plan, on the household list', () => {
    assert.equal(ledgerForTier(null), 'personal');
    assert.equal(ledgerForTier(undefined), 'personal');
    assert.equal(ledgerForTier('RESIDENTIAL_SINGLE'), 'personal');
    assert.equal(ledgerForTier('RESIDENTIAL_DUO'), 'personal');
  });

  it('opens the business list only for a commercial plan', () => {
    assert.equal(ledgerForTier('INDUSTRIAL_SOLO'), 'business');
    assert.equal(ledgerForTier('INDUSTRIAL_FLEET'), 'business');
  });

  it('does not offer the other deck, except the category an item already has', () => {
    assert.equal(categoryChoices('personal', '').some((choice) => choice.value === 'vehicles'), false);
    assert.equal(categoryChoices('business', '').some((choice) => choice.value === 'watches'), false);
    assert.equal(categoryChoices('personal', 'vehicles')[0]?.value, 'vehicles');
    assert.equal(categoryAllowed('personal', 'vehicles', ''), false);
    assert.equal(categoryAllowed('personal', 'vehicles', 'vehicles'), true);
    assert.equal(categoryAllowed('personal', 'watches', ''), true);
    assert.equal(recordChoices('personal', '').some((choice) => choice.value === 'work'), true);
    assert.equal(recordChoices('business', '').some((choice) => choice.value === 'personal'), false);
  });

  it('always makes the owner pick a filing: there is no "Not set" choice', () => {
    for (const account of ['personal', 'business'] as const) {
      const options = recordChoices(account, '');
      assert.ok(options.length > 0);
      assert.equal(options.some((choice) => (choice.value as string) === '' || /not set/i.test(choice.label)), false);
    }
    assert.deepEqual(recordChoices('personal', '').map((choice) => choice.value), ['personal', 'work', 'school', 'collectible']);
    assert.deepEqual(recordChoices('business', '').map((choice) => choice.value), ['work']);
  });
});

describe('category decks', () => {
  it('has twenty-two personal and fourteen business categories, each with a name and an icon', () => {
    assert.equal(PERSONAL_CATEGORIES.length, 22);
    assert.equal(BUSINESS_CATEGORIES.length, 14);
    for (const entry of [...PERSONAL_CATEGORIES, ...BUSINESS_CATEGORIES]) {
      assert.ok(entry.label.length > 0);
      assert.ok(entry.icon);
    }
  });

  it('never shares an id or a label between the decks', () => {
    assert.equal(new Set(ASSET_CATEGORIES).size, PERSONAL_CATEGORY_IDS.length + BUSINESS_CATEGORY_IDS.length);
    assert.equal(new Set(ASSET_CATEGORIES.map((id) => CATEGORY_LABELS[id])).size, ASSET_CATEGORIES.length);
  });

  it('knows which deck a category is in', () => {
    assert.equal(deckOf('watches'), 'personal');
    assert.equal(deckOf('fragrance'), 'personal');
    assert.equal(deckOf('vehicles'), 'business');
    assert.deepEqual(categoriesInDeck('business').map((entry) => entry.id), [...BUSINESS_CATEGORY_IDS]);
  });

  it('offers fragrance, apparel, art and wine on the personal category grid', () => {
    const labels = Object.fromEntries(PERSONAL_CATEGORIES.map((entry) => [entry.id, entry.label]));
    assert.equal(labels.fragrance, 'Fragrance & Beauty');
    assert.equal(labels.apparel, 'Luxury Apparel');
    assert.equal(labels.collectibles, 'Art & Collectibles');
    assert.equal(labels.wine, 'Wine & Spirits');
  });
});
