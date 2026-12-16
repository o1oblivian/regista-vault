import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { suggestedTaxAmount } from './taxAmount';

describe('suggested tax amount', () => {
  it('takes 10% GST out of an Australian price that includes it', () => {
    assert.equal(suggestedTaxAmount('1100', 'included', 'AUD'), '100.00');
    assert.equal(suggestedTaxAmount('110', 'included', 'AUD'), '10.00');
  });

  it('adds 10% GST on top of an Australian price', () => {
    assert.equal(suggestedTaxAmount('1000', 'extra', 'AUD'), '100.00');
  });

  it('uses the usual rate for other GST and VAT countries', () => {
    assert.equal(suggestedTaxAmount('115', 'included', 'NZD'), '15.00');
    assert.equal(suggestedTaxAmount('100', 'extra', 'GBP'), '20.00');
  });

  it('leaves a typed amount alone where there is no single rate', () => {
    assert.equal(suggestedTaxAmount('100', 'included', 'USD'), null);
    assert.equal(suggestedTaxAmount('100', 'extra', 'HKD'), null);
  });

  it('clears the amount when the price is empty, and does nothing until a mode is chosen', () => {
    assert.equal(suggestedTaxAmount('', 'included', 'AUD'), '');
    assert.equal(suggestedTaxAmount('100', '', 'AUD'), null);
    assert.equal(suggestedTaxAmount('100', 'hidden', 'AUD'), null);
  });
});
