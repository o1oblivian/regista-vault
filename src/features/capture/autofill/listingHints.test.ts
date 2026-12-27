import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { brandFromItemName } from './listingHints';

describe('brand from an entered item name', () => {
  it('fills an obvious known maker, wherever it sits in the name', () => {
    assert.equal(brandFromItemName('Charger Samsung'), 'Samsung');
    assert.equal(brandFromItemName('Samsung Galaxy Z Fold8 Ultra 256GB Cream'), 'Samsung');
    assert.equal(brandFromItemName('Sony WH-1000XM5 Headphones'), 'Sony');
    assert.equal(brandFromItemName('Tesla Powerwall 3 Home Battery'), 'Tesla');
    assert.equal(brandFromItemName('LG mobile'), 'LG');
  });

  it('stays blank when the name only says what the item fits, or names no known maker', () => {
    assert.equal(brandFromItemName('Case for Samsung Galaxy S25'), undefined);
    assert.equal(brandFromItemName('Clear phone case'), undefined);
    assert.equal(brandFromItemName('Powerwall 3 Home Battery'), undefined);
    assert.equal(brandFromItemName(''), undefined);
  });
});
