import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';
import type { VaultDocument } from '@/types/asset';

import { resolveProofDestination } from './proofDestination';

function doc(overrides: Partial<VaultDocument>): VaultDocument {
  return { id: 'd1', assetId: 'a1', kind: 'receipt', title: 'Doc', fileUri: 'file:///doc.jpg', createdAt: 1, ...overrides };
}

const asset = makeAsset({ id: 'a1', receiptUrl: undefined });

describe('resolveProofDestination: missing proof', () => {
  it('opens Add document with the right type for each file-based proof', () => {
    assert.deepEqual(resolveProofDestination('receipt', asset, []), { to: 'add-document', kind: 'receipt' });
    assert.deepEqual(resolveProofDestination('warranty', asset, []), { to: 'add-document', kind: 'warranty' });
    assert.deepEqual(resolveProofDestination('extras', asset, []), { to: 'add-document', kind: 'manual' });
  });

  it('opens Edit item on the exact field for the serial and the warranty provider', () => {
    assert.deepEqual(resolveProofDestination('serial', asset, []), { to: 'edit', focus: 'serialNumber' });
    assert.deepEqual(resolveProofDestination('provider', asset, []), { to: 'edit', focus: 'warrantyProvider' });
  });

  it('opens Edit item at the top, where the photos are, for the photo', () => {
    assert.deepEqual(resolveProofDestination('photo', asset, []), { to: 'edit' });
  });
});

describe('resolveProofDestination: proof already on file', () => {
  it('opens the filed receipt, warranty card or manual', () => {
    const receipt = doc({ id: 'r', kind: 'receipt' });
    const card = doc({ id: 'w', kind: 'warranty' });
    const policy = doc({ id: 'p', kind: 'insurance' });
    assert.deepEqual(resolveProofDestination('receipt', asset, [receipt, card, policy]), { to: 'document', document: receipt });
    assert.deepEqual(resolveProofDestination('warranty', asset, [receipt, card, policy]), { to: 'document', document: card });
    assert.deepEqual(resolveProofDestination('extras', asset, [receipt, card, policy]), { to: 'document', document: policy });
  });

  it('prefers a manual over other documents on the manual or policy line', () => {
    const other = doc({ id: 'o', kind: 'other' });
    const manual = doc({ id: 'm', kind: 'manual' });
    assert.deepEqual(resolveProofDestination('extras', asset, [other, manual]), { to: 'document', document: manual });
  });

  it('does not open a repair receipt as the manual or policy', () => {
    const repair = doc({ id: 'w', kind: 'other', title: 'Repair record · 10 Dec 2026' });
    assert.deepEqual(resolveProofDestination('extras', asset, [repair]), { to: 'add-document', kind: 'manual' });
  });

  it('opens a receipt saved on the item itself', () => {
    const withReceipt = makeAsset({ id: 'a2', name: 'Camera', receiptUrl: 'file:///r.jpg' });
    const result = resolveProofDestination('receipt', withReceipt, []);
    assert.equal(result.to, 'receipt-file');
    if (result.to === 'receipt-file') assert.equal(result.document.fileUri, 'file:///r.jpg');
  });

  it('goes to Add document when the document is recorded but its file is missing', () => {
    const unfiled = doc({ kind: 'warranty', fileUri: '' });
    assert.deepEqual(resolveProofDestination('warranty', asset, [unfiled]), { to: 'add-document', kind: 'warranty' });
  });

  it('still opens Edit item on the field when the serial and provider are filled in', () => {
    const full = makeAsset({ serialNumber: 'SN1', warrantyProvider: 'Maker' });
    assert.deepEqual(resolveProofDestination('serial', full, []), { to: 'edit', focus: 'serialNumber' });
    assert.deepEqual(resolveProofDestination('provider', full, []), { to: 'edit', focus: 'warrantyProvider' });
  });
});
