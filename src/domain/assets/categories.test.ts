import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ASSET_CATEGORIES, BUSINESS_CATEGORY_IDS, PERSONAL_CATEGORY_IDS } from '@/types/asset';

import {
  CATEGORY_EXAMPLES,
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  CATEGORY_SHORT_LABELS,
  categoriesForMenu,
  categoriesInDeck,
  compareCategoryLabels,
  listProofLabel,
} from './categories';

/** "Retail & Point of Sale (POS)": every word starts with a capital, apart from these joining words. */
const JOINERS = new Set(['&', 'of', 'and']);
const isTitleCase = (label: string) => label.split(' ').every((word) => JOINERS.has(word) || /^[A-Z0-9(]/.test(word));

describe('category names', () => {
  it('has a full name, a short name, an icon and an example for every category', () => {
    for (const id of ASSET_CATEGORIES) {
      assert.ok(CATEGORY_LABELS[id]?.trim(), `${id} has a label`);
      assert.ok(CATEGORY_SHORT_LABELS[id]?.trim(), `${id} has a short label`);
      assert.ok(CATEGORY_ICONS[id], `${id} has an icon`);
      assert.ok(CATEGORY_EXAMPLES[id]?.trim(), `${id} has an example`);
    }
  });

  it('writes every name in the same Title Case, so the list reads as one set', () => {
    for (const id of ASSET_CATEGORIES) {
      assert.ok(isTitleCase(CATEGORY_LABELS[id]), `"${CATEGORY_LABELS[id]}" is Title Case`);
      assert.ok(isTitleCase(CATEGORY_SHORT_LABELS[id]), `"${CATEGORY_SHORT_LABELS[id]}" is Title Case`);
    }
  });

  it('gives each chip in a deck its own short name', () => {
    for (const ids of [PERSONAL_CATEGORY_IDS, BUSINESS_CATEGORY_IDS]) {
      const shorts = ids.map((id) => CATEGORY_SHORT_LABELS[id]);
      assert.equal(new Set(shorts).size, ids.length);
    }
  });

  it('spells jewellery the way the rest of the app does', () => {
    assert.equal(CATEGORY_LABELS.jewellery, 'Jewellery & Valuables');
    assert.equal(CATEGORY_SHORT_LABELS.jewellery, 'Jewellery');
    for (const id of ASSET_CATEGORIES) {
      for (const text of [CATEGORY_LABELS[id], CATEGORY_SHORT_LABELS[id], CATEGORY_EXAMPLES[id]]) {
        assert.doesNotMatch(text, /jewelry/i, text);
      }
    }
  });

  it('keeps art in one place: Art & Collectibles, not Jewellery & Valuables', () => {
    assert.match(CATEGORY_EXAMPLES.collectibles, /art/i);
    assert.doesNotMatch(CATEGORY_EXAMPLES.jewellery, /\bart\b/i);
  });

  it('leaves Unverified off a collection row and keeps the other proof words', () => {
    assert.equal(listProofLabel('unverified'), '');
    assert.equal(listProofLabel('partial'), 'Partial proof');
    assert.equal(listProofLabel('verified'), 'Verified');
    assert.equal(listProofLabel('verified', true), '');
  });

  it('lists the personal categories in the order of the ids, and none twice', () => {
    assert.deepEqual(categoriesInDeck('personal').map((entry) => entry.id), [...PERSONAL_CATEGORY_IDS]);
    assert.equal(PERSONAL_CATEGORY_IDS.length, 25);
    assert.equal(BUSINESS_CATEGORY_IDS.length, 15);
    assert.equal(CATEGORY_LABELS.cars, 'Cars & Vehicles');
    assert.equal(CATEGORY_LABELS.garden, 'Garden, Lawn & Property');
    assert.equal(CATEGORY_LABELS.safety, 'Safety & Compliance');
    assert.equal(CATEGORY_LABELS.grounds, 'Garden, Lawn & Grounds');
    assert.equal(CATEGORY_SHORT_LABELS.tech, 'Computers');
    assert.equal(CATEGORY_SHORT_LABELS.electronics, 'Phones & Devices');
    assert.equal(CATEGORY_SHORT_LABELS.vehicles, 'Cars & Vehicles');
    assert.equal(CATEGORY_SHORT_LABELS.security, 'Safety & Compliance');
    for (const deck of ['personal', 'business'] as const) {
      const labels = categoriesForMenu(deck).map((entry) => entry.label);
      assert.deepEqual(labels, [...labels].sort(compareCategoryLabels));
    }
  });
});
