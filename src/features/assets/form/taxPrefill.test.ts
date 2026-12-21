import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from './formValues';
import { taxPrefillPatch } from './taxPrefill';

describe('tax prefill', () => {
  it('fills Australian GST as included, at 10%', () => {
    const patch = taxPrefillPatch({ ...emptyFormValues(), currency: 'AUD', purchasePrice: '110' }, {});
    assert.deepEqual(patch, { taxRate: '10', priceTax: 'included', gstPaid: '10.00' });
  });

  it('keeps a receipt GST and does not replace it with the default rate', () => {
    const patch = taxPrefillPatch(
      { ...emptyFormValues(), currency: 'AUD', purchasePrice: '51.94', gstPaid: '4.72', priceTax: 'included' },
      {}
    );
    assert.deepEqual(patch, { taxRate: '10' });
  });

  it('replaces an ex-GST subtotal that landed in the tax field', () => {
    const patch = taxPrefillPatch(
      { ...emptyFormValues(), currency: 'AUD', purchasePrice: '51.94', gstPaid: '47.22', priceTax: 'included' },
      {}
    );
    assert.equal(patch?.gstPaid, '4.72');
    assert.equal(patch?.taxRate, '10');
  });

  it('leaves a typed tax amount alone once the rate is already filled', () => {
    const patch = taxPrefillPatch(
      {
        ...emptyFormValues(),
        currency: 'AUD',
        purchasePrice: '51.94',
        gstPaid: '47.22',
        priceTax: 'included',
        taxRate: '10',
      },
      {}
    );
    assert.equal(patch, null);
  });

  it('uses a saved United States default rate', () => {
    const patch = taxPrefillPatch({ ...emptyFormValues(), currency: 'USD', purchasePrice: '100' }, { USD: 8.25 });
    assert.equal(patch?.priceTax, 'extra');
    assert.equal(patch?.taxRate, '8.25');
    assert.equal(patch?.gstPaid, '8.25');
  });
});
