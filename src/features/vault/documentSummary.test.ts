import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { VaultDocument } from '@/types/asset';

import { describeVaultPanel, formatVaultSize, summarizeDocuments } from './documentSummary';

const doc = (kind: VaultDocument['kind'], sizeBytes?: number): VaultDocument => ({
  id: `${kind}-${sizeBytes}`,
  kind,
  title: kind,
  fileUri: 'file:///x',
  sizeBytes,
  createdAt: 0,
});

describe('vault summary', () => {
  it('counts kinds and adds up sizes, treating a missing size as zero', () => {
    const summary = summarizeDocuments([doc('receipt', 1000), doc('receipt'), doc('warranty', 500), doc('manual', 250)]);
    assert.deepEqual(summary, { total: 4, receipts: 2, warranties: 1, bytes: 1750 });
  });

  it('words an empty, single and larger Vault', () => {
    assert.equal(describeVaultPanel(summarizeDocuments([]), true).headline, 'Nothing stored yet');
    assert.equal(describeVaultPanel(summarizeDocuments([doc('receipt')]), true).headline, '1 document kept safe');
    assert.equal(
      describeVaultPanel(summarizeDocuments([doc('receipt'), doc('manual')]), true).headline,
      '2 documents kept safe'
    );
  });

  it('is honest about the lock being off', () => {
    const summary = summarizeDocuments([doc('receipt')]);
    assert.match(describeVaultPanel(summary, true).caption, /locked/);
    assert.match(describeVaultPanel(summary, false).caption, /lock is off/);
  });

  it('shows a dash instead of 0 B for an empty Vault', () => {
    assert.equal(formatVaultSize(summarizeDocuments([])), '—');
    assert.notEqual(formatVaultSize(summarizeDocuments([doc('receipt', 2048)])), '—');
  });
});
