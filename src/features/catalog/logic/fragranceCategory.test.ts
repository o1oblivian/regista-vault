import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CATEGORY_SHORT_LABELS, categoriesInDeck } from '@/features/assets/categories';

import { detectCategoryFromText } from './specHeuristics';

describe('fragrance category', () => {
  it('is on the personal grid the wizard uses', () => {
    const chips = categoriesInDeck('personal').map((entry) => CATEGORY_SHORT_LABELS[entry.id]);
    for (const label of ['Fragrance', 'Luxury apparel', 'Art & collectibles', 'Wine & spirits']) {
      assert.ok(chips.includes(label), label);
    }
  });

  it('files perfume language as fragrance, ahead of bags and tech', () => {
    const titles = [
      'Chanel Bleu Eau de Parfum 100ml',
      'Dior Sauvage Eau de Toilette',
      'Creed Aventus EDP',
      'Tom Ford E.D.T.',
      'Maison Francis extrait de parfum',
      'Acqua di Parma cologne',
      'Byredo fragrance',
      'Le Labo perfume gift bag',
    ];
    for (const title of titles) {
      assert.equal(detectCategoryFromText(title), 'fragrance', title);
    }
    assert.equal(detectCategoryFromText('Hermes Birkin handbag'), 'bags');
    assert.equal(detectCategoryFromText('Apple MacBook laptop'), 'tech');
    assert.equal(detectCategoryFromText('Ninja BlastBoss'), 'appliances');
    assert.equal(detectCategoryFromText('Kitchen kettle'), 'appliances');
    assert.equal(detectCategoryFromText('Countertop microwave'), 'appliances');
  });
});