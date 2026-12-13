import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';
import type { VaultDocument } from '@/types/asset';

import { computeProofScore, didReachClaimReady, proofTierFor } from './proofScore';

describe('didReachClaimReady', () => {
  it('celebrates the moment an item crosses into claim-ready', () => {
    assert.equal(didReachClaimReady('strong', 'claim-ready'), true);
    assert.equal(didReachClaimReady('thin', 'claim-ready'), true);
  });

  it('stays quiet when an item is first seen already complete', () => {
    assert.equal(didReachClaimReady(undefined, 'claim-ready'), false);
  });

  it('stays quiet when nothing changed or it dropped', () => {
    assert.equal(didReachClaimReady('claim-ready', 'claim-ready'), false);
    assert.equal(didReachClaimReady('claim-ready', 'strong'), false);
    assert.equal(didReachClaimReady('building', 'strong'), false);
  });
});

function doc(kind: VaultDocument['kind']): VaultDocument {
  return { id: `d-${kind}`, kind, title: kind, fileUri: `file://${kind}.jpg`, createdAt: 0 };
}

describe('computeProofScore', () => {
  it('weights add up to 100 when everything is on file', () => {
    const result = computeProofScore(
      makeAsset({ serialNumber: 'SN1', photoUrl: 'file://p.jpg', warrantyProvider: 'Apple', receiptUrl: 'file://r.jpg' }),
      [doc('warranty'), doc('manual')]
    );
    assert.equal(result.score, 100);
    assert.equal(result.tier, 'claim-ready');
    assert.equal(result.next, null);
    assert.ok(result.items.every((item) => item.isDone));
  });

  it('scores only a photo for an otherwise bare item', () => {
    const result = computeProofScore(makeAsset({ photoUrl: 'file://p.jpg' }), []);
    assert.equal(result.score, 10);
    assert.equal(result.tier, 'thin');
  });

  it('counts a receipt document or the asset receipt, not both twice', () => {
    const viaAsset = computeProofScore(makeAsset({ photoUrl: '', receiptUrl: 'file://r.jpg' }), []);
    const viaDoc = computeProofScore(makeAsset({ photoUrl: '' }), [doc('receipt')]);
    const both = computeProofScore(makeAsset({ photoUrl: '', receiptUrl: 'file://r.jpg' }), [doc('receipt')]);
    assert.equal(viaAsset.score, 30);
    assert.equal(viaDoc.score, 30);
    assert.equal(both.score, 30);
  });

  it('recommends the most valuable missing item first', () => {
    const result = computeProofScore(makeAsset({ photoUrl: 'file://p.jpg', serialNumber: 'SN1' }), []);
    assert.equal(result.next?.key, 'receipt');

    const withReceipt = computeProofScore(
      makeAsset({ photoUrl: 'file://p.jpg', serialNumber: 'SN1', receiptUrl: 'file://r.jpg' }),
      []
    );
    assert.equal(withReceipt.next?.key, 'warranty');
  });

  it('does not count a repair receipt or calibration certificate as the manual or policy', () => {
    const repair: VaultDocument = { ...doc('other'), id: 'w1', title: 'Repair record · 10 Dec 2026' };
    const result = computeProofScore(makeAsset({ photoUrl: '' }), [repair]);
    assert.equal(result.items.find((item) => item.key === 'extras')?.isDone, false);
  });

  it('accepts a manual, insurance policy or other document as the extra', () => {
    for (const kind of ['manual', 'insurance', 'other'] as const) {
      const result = computeProofScore(makeAsset({ photoUrl: '' }), [doc(kind)]);
      assert.equal(result.items.find((item) => item.key === 'extras')?.isDone, true, kind);
    }
  });
});

describe('proofTierFor', () => {
  it('has stable boundaries', () => {
    assert.equal(proofTierFor(0), 'thin');
    assert.equal(proofTierFor(39), 'thin');
    assert.equal(proofTierFor(40), 'building');
    assert.equal(proofTierFor(69), 'building');
    assert.equal(proofTierFor(70), 'strong');
    assert.equal(proofTierFor(89), 'strong');
    assert.equal(proofTierFor(90), 'claim-ready');
  });
});