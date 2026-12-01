import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ASSET_CATEGORIES, BUSINESS_CATEGORY_IDS, PERSONAL_CATEGORY_IDS } from '@/types/asset';

import { BUSINESS_CATEGORIES, CATEGORY_LABELS, PERSONAL_CATEGORIES, categoriesInDeck, deckOf } from '../assets/categories';
import { decksFor, parseAccountType } from './accountType';

describe('account type', () => {
  it('reads a stored value, and falls back to personal for anything else', () => {
    assert.equal(parseAccountType('business'), 'business');
    assert.equal(parseAccountType('dual'), 'dual');
    assert.equal(parseAccountType('nonsense'), 'personal');
    assert.equal(parseAccountType(undefined), 'personal');
  });

  it('offers one deck to a personal or business account and both to a dual one', () => {
    assert.deepEqual(decksFor('personal'), ['personal']);
    assert.deepEqual(decksFor('business'), ['business']);
    assert.deepEqual(decksFor('dual'), ['personal', 'business']);
  });
});

describe('category decks', () => {
  it('has sixteen personal and fourteen business categories, each with a name and an icon', () => {
    assert.equal(PERSONAL_CATEGORIES.length, 16);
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
    assert.equal(deckOf('vehicles'), 'business');
    assert.deepEqual(categoriesInDeck('business').map((entry) => entry.id), [...BUSINESS_CATEGORY_IDS]);
  });
});
