import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from './formValues';
import { computeFormProof } from './formProof';

describe('computeFormProof', () => {
  it('starts at zero for a blank form and points at the receipt first', () => {
    const proof = computeFormProof(emptyFormValues());
    assert.equal(proof.score, 0);
    assert.equal(proof.tier, 'thin');
    assert.equal(proof.next?.key, 'receipt');
  });

  it('rises as proof is added, with the same weights as the item screen', () => {
    const base = emptyFormValues();
    assert.equal(computeFormProof({ ...base, photoUri: 'file:///p.jpg' }).score, 10);
    assert.equal(computeFormProof({ ...base, photoUri: 'file:///p.jpg', serialNumber: 'SN1' }).score, 35);
    assert.equal(computeFormProof({ ...base, receiptUri: 'file:///r.jpg' }).score, 30);
  });

  it('counts a scanned warranty card as the warranty document', () => {
    const proof = computeFormProof({ ...emptyFormValues(), warrantyCardUri: 'file:///w.jpg' });
    assert.equal(proof.score, 25);
  });

  it('ignores a serial or provider that is only spaces', () => {
    const proof = computeFormProof({ ...emptyFormValues(), serialNumber: '   ', warrantyProvider: '  ' });
    assert.equal(proof.score, 0);
  });

  it('reaches claim-ready when everything is supplied', () => {
    const proof = computeFormProof({
      ...emptyFormValues(),
      photoUri: 'file:///p.jpg',
      receiptUri: 'file:///r.jpg',
      warrantyCardUri: 'file:///w.jpg',
      serialNumber: 'SN1',
      warrantyProvider: 'Maker',
    });
    assert.equal(proof.score, 95);
    assert.equal(proof.tier, 'claim-ready');
  });
});
