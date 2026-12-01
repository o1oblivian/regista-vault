import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { deriveAssetStatus } from './asset-status';

describe('deriveAssetStatus', () => {
  it('is unverified with no evidence at all', () => {
    assert.equal(deriveAssetStatus({}), 'unverified');
  });

  it('is partial with a single piece of evidence', () => {
    assert.equal(deriveAssetStatus({ serialNumber: 'SN1' }), 'partial');
    assert.equal(deriveAssetStatus({ receiptUrl: 'file://r.jpg' }), 'partial');
    assert.equal(deriveAssetStatus({ warrantyCardUrl: 'file://w.jpg' }), 'partial');
  });

  it('is verified with a receipt and a warranty card', () => {
    assert.equal(deriveAssetStatus({ receiptUrl: 'file://r.jpg', warrantyCardUrl: 'file://w.jpg' }), 'verified');
  });

  it('is verified with a serial number and any proof of purchase', () => {
    assert.equal(deriveAssetStatus({ serialNumber: 'SN1', receiptUrl: 'file://r.jpg' }), 'verified');
    assert.equal(deriveAssetStatus({ serialNumber: 'SN1', warrantyCardUrl: 'file://w.jpg' }), 'verified');
  });

  it('treats empty strings as missing evidence', () => {
    assert.equal(deriveAssetStatus({ serialNumber: '', receiptUrl: '' }), 'unverified');
  });
});
