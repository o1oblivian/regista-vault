import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { claimableInfo, filedAsInfo, formTaxCode, purchasedFromInfo, taxInfo } from './fieldInfo';

describe('price step info', () => {
  it('follows the item currency unless a tax country was chosen for this item', () => {
    assert.equal(formTaxCode('AUD', ''), 'AUD');
    assert.equal(formTaxCode('AUD', 'GBP'), 'GBP');
  });

  it('names the tax and the shops for the selected currency', () => {
    const australia = taxInfo('AUD');
    assert.equal(australia.title, 'Australia · GST');
    assert.match(australia.message, /GST/);
    assert.match(purchasedFromInfo('AUD').message, /JB Hi-Fi/);
    assert.match(purchasedFromInfo('AUD').message, /Australia/);

    const states = taxInfo('USD');
    assert.equal(states.title, 'United States · Sales tax');
    assert.match(states.message, /Sales tax|sales tax/);
    assert.match(purchasedFromInfo('USD').message, /Best Buy/);
    assert.doesNotMatch(purchasedFromInfo('USD').message, /JB Hi-Fi/);

    assert.match(filedAsInfo('GBP').message, /United Kingdom/);
    assert.match(filedAsInfo('GBP').message, /VAT/);
    assert.match(claimableInfo('JPY').message, /Japan/);
    assert.match(claimableInfo('JPY').message, /consumption tax/);
    assert.match(claimableInfo('JPY').message, /JPY/);
  });
});
