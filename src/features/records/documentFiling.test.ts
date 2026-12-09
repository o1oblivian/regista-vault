import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { assetIdsWithReceipt } from './recordClass';
import { documentStatusLine, fileDocument } from './documentFiling';

const watch = (recordClass?: 'work' | 'personal' | 'collectible') => ({ name: 'Drill', recordClass });

describe('fileDocument', () => {
  it('puts a receipt on a Work item into Work records and the pack', () => {
    const filing = fileDocument({ kind: 'receipt' }, watch('work'));
    assert.equal(filing.destination, 'work');
    assert.equal(filing.inWorkPack, true);
  });

  it('keeps other documents on a Work item with the item, out of the pack', () => {
    const filing = fileDocument({ kind: 'manual' }, watch('work'));
    assert.equal(filing.destination, 'work');
    assert.equal(filing.inWorkPack, false);
  });

  it('follows the item for personal and luxury, and never enters the Work pack', () => {
    assert.equal(fileDocument({ kind: 'receipt' }, watch('personal')).destination, 'personal');
    assert.equal(fileDocument({ kind: 'receipt' }, watch('collectible')).destination, 'collectible');
    assert.equal(fileDocument({ kind: 'receipt' }, watch('personal')).inWorkPack, false);
  });

  it('leaves a document with no item, or an item with no class, out of every record', () => {
    assert.equal(fileDocument({ kind: 'receipt' }, undefined).destination, 'unlinked');
    assert.equal(fileDocument({ kind: 'receipt' }, watch()).destination, 'unclassified');
    assert.equal(fileDocument({ kind: 'receipt' }, undefined).inWorkPack, false);
  });

  it('names a saved receipt or warranty by what it is, and by the folder when the item has one', () => {
    const saved = { kind: 'receipt' as const, fileUri: 'file:///receipt.jpg' };
    assert.equal(documentStatusLine(saved, watch()), 'Receipt');
    assert.equal(documentStatusLine({ kind: 'warranty', fileUri: 'file:///card.jpg' }, watch()), 'Warranty');
    assert.equal(documentStatusLine(saved, watch('work')), 'Receipt · Work');
    assert.equal(documentStatusLine(saved, { name: 'Bag', recordClass: 'school' }), 'Receipt · School');
    assert.equal(documentStatusLine({ kind: 'receipt', fileUri: '' }, watch()), 'Receipt · Not filed');
  });

  it('agrees with the "receipts on file" count on the Work tab', () => {
    const asset = { id: 'a1', receiptUrl: undefined, name: 'Drill', recordClass: 'work' as const };
    const document = { assetId: 'a1', kind: 'receipt' as const };
    assert.equal(fileDocument(document, asset).inWorkPack, assetIdsWithReceipt([asset], [document]).has('a1'));
  });

  it('never claims what is deductible', () => {
    const text = [undefined, watch(), watch('work'), watch('personal'), watch('collectible')]
      .map((asset) => fileDocument({ kind: 'receipt' }, asset).hint)
      .join(' ')
      .toLowerCase();
    assert.ok(!/claim|deduct|tax/.test(text));
  });
});
