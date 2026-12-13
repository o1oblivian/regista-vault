import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { assetIdsWithReceipt } from '@/domain/records/recordClass';

import { documentStatusLine, fileDocument } from './documentFiling';

const watch = (recordClass?: 'work' | 'personal' | 'school' | 'collectible') => ({ name: 'Drill', recordClass });

describe('fileDocument', () => {
  it('puts a receipt on a Work item into Work records and the pack', () => {
    const filing = fileDocument({ kind: 'receipt' }, watch('work'));
    assert.equal(filing.destination, 'work');
    assert.equal(filing.inRecordsPack, true);
  });

  it('keeps other documents on a Work item with the item, out of the pack', () => {
    const filing = fileDocument({ kind: 'manual' }, watch('work'));
    assert.equal(filing.destination, 'work');
    assert.equal(filing.inRecordsPack, false);
  });

  it('puts a receipt on a School / Kids item into School records and its pack, exactly as Work does', () => {
    const receipt = fileDocument({ kind: 'receipt' }, watch('school'));
    assert.equal(receipt.destination, 'school');
    assert.equal(receipt.tag, 'School');
    assert.equal(receipt.inRecordsPack, true);
    assert.match(receipt.hint, /^School \/ Kids records\. Counts as a receipt on file for Drill and goes into its records pack\.$/);

    const manual = fileDocument({ kind: 'manual' }, watch('school'));
    assert.equal(manual.destination, 'school');
    assert.equal(manual.inRecordsPack, false);
    assert.match(manual.hint, /only receipts go into the pack/);
  });

  it('follows the item for personal and luxury, and never enters a records pack', () => {
    assert.equal(fileDocument({ kind: 'receipt' }, watch('personal')).destination, 'personal');
    assert.equal(fileDocument({ kind: 'receipt' }, watch('collectible')).destination, 'collectible');
    assert.equal(fileDocument({ kind: 'receipt' }, watch('personal')).inRecordsPack, false);
    assert.equal(fileDocument({ kind: 'receipt' }, watch('collectible')).inRecordsPack, false);
  });

  it('leaves a document with no item, or an item with no class, out of every record', () => {
    assert.equal(fileDocument({ kind: 'receipt' }, undefined).destination, 'unlinked');
    assert.equal(fileDocument({ kind: 'receipt' }, watch()).destination, 'unclassified');
    assert.equal(fileDocument({ kind: 'receipt' }, undefined).inRecordsPack, false);
  });

  it('names a saved receipt or warranty by what it is, and by the folder when the item has one', () => {
    const saved = { kind: 'receipt' as const, fileUri: 'file:///receipt.jpg' };
    assert.equal(documentStatusLine(saved, watch()), 'Receipt');
    assert.equal(documentStatusLine({ kind: 'warranty', fileUri: 'file:///card.jpg' }, watch()), 'Warranty');
    assert.equal(documentStatusLine(saved, watch('work')), 'Receipt · Work');
    assert.equal(documentStatusLine(saved, { name: 'Bag', recordClass: 'school' }), 'Receipt · School');
    assert.equal(documentStatusLine({ kind: 'receipt', fileUri: '' }, watch()), 'Receipt · No file');
  });

  it('agrees with the "receipts on file" count on the Work and School tabs', () => {
    for (const recordClass of ['work', 'school'] as const) {
      const asset = { id: 'a1', receiptUrl: undefined, name: 'Drill', recordClass };
      const document = { assetId: 'a1', kind: 'receipt' as const };
      assert.equal(fileDocument(document, asset).inRecordsPack, assetIdsWithReceipt([asset], [document]).has('a1'), recordClass);
    }
  });

  it('never claims what is deductible', () => {
    const text = [undefined, watch(), watch('work'), watch('school'), watch('personal'), watch('collectible')]
      .flatMap((asset) => [fileDocument({ kind: 'receipt' }, asset).hint, fileDocument({ kind: 'manual' }, asset).hint])
      .join(' ')
      .toLowerCase();
    assert.ok(!/claim|deduct|tax/.test(text));
  });
});
