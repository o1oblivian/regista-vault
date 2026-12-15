import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { capitalizeItemName } from './itemName';

describe('item name', () => {
  it('capitalises the first letter of a name typed in lowercase and trims it', () => {
    assert.equal(capitalizeItemName('cordless drill'), 'Cordless drill');
    assert.equal(capitalizeItemName('  breville barista express  '), 'Breville barista express');
    assert.equal(capitalizeItemName('éclair mixer'), 'Éclair mixer');
  });

  it('changes nothing but the first letter', () => {
    assert.equal(capitalizeItemName('sony WH-1000XM5 headphones'), 'Sony WH-1000XM5 headphones');
    assert.equal(capitalizeItemName('lg c4 55-inch oled tv'), 'Lg c4 55-inch oled tv');
  });

  it('leaves a name that already starts with a capital or a digit alone', () => {
    assert.equal(capitalizeItemName('Cordless Drill'), 'Cordless Drill');
    assert.equal(capitalizeItemName('55-inch TV'), '55-inch TV');
    assert.equal(capitalizeItemName('DeWalt 18V Drill'), 'DeWalt 18V Drill');
  });

  it('keeps a brand written with a capital inside it, such as iPhone or eBike', () => {
    assert.equal(capitalizeItemName('iPhone 15 Pro'), 'iPhone 15 Pro');
    assert.equal(capitalizeItemName('eBike battery'), 'eBike battery');
  });

  it('copes with an empty name', () => {
    assert.equal(capitalizeItemName(''), '');
    assert.equal(capitalizeItemName('   '), '');
  });
});
