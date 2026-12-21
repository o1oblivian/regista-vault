import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  extractedTaxIsUsable,
  parseTaxRate,
  resolvedTaxRate,
  taxFigures,
  taxPresetFor,
} from './taxPresets';

describe('tax presets', () => {
  it('keys the usual countries by country code and by currency', () => {
    assert.deepEqual(taxPresetFor('AU'), { country: 'AU', currency: 'AUD', label: 'GST', rate: 10, inclusive: true });
    assert.equal(taxPresetFor('AUD').rate, 10);
    assert.equal(taxPresetFor('NZD').rate, 15);
    assert.equal(taxPresetFor('SGD').rate, 9);
    assert.equal(taxPresetFor('GB').label, 'VAT');
    assert.equal(taxPresetFor('JPY').label, 'Consumption Tax');
    assert.equal(taxPresetFor('CAD').inclusive, false);
    assert.equal(taxPresetFor('EUR').rate, 20);
    assert.equal(taxPresetFor('USD').label, 'Sales Tax');
    assert.equal(taxPresetFor('USD').rate, 0);
    assert.deepEqual(taxPresetFor('HKD'), { country: '', currency: '', label: 'Tax', rate: 0, inclusive: true });
  });

  it('uses a saved default rate for that currency', () => {
    assert.equal(resolvedTaxRate('USD', { USD: 8.25 }), 8.25);
    assert.equal(resolvedTaxRate('AUD', { USD: 8.25 }), 10);
  });

  it('accepts a decimal rate up to 30%', () => {
    assert.equal(parseTaxRate('8.25'), 8.25);
    assert.equal(parseTaxRate('0'), 0);
    assert.equal(parseTaxRate('30'), 30);
    assert.equal(parseTaxRate('30.01'), null);
    assert.equal(parseTaxRate('8.255'), null);
  });

  it('splits an inclusive price into tax and subtotal', () => {
    assert.deepEqual(taxFigures('51.94', 10, true), { taxAmount: '4.72', subtotal: '47.22' });
    assert.deepEqual(taxFigures('2000', 10, true), { taxAmount: '181.82', subtotal: '1818.18' });
    assert.deepEqual(taxFigures('100', 5, false), { taxAmount: '5.00', subtotal: '100.00' });
  });

  it('keeps a real GST amount and rejects the ex-GST subtotal', () => {
    assert.equal(extractedTaxIsUsable(51.94, 4.72, true), true);
    assert.equal(extractedTaxIsUsable(51.94, 47.22, true), false);
    assert.equal(extractedTaxIsUsable(51.94, 51.94, true), false);
  });
});
