import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ocrHint, photoStatusBadges } from './photoStatus';

describe('ocrHint', () => {
  it('names a brand and model, and falls back to a serial', () => {
    assert.equal(ocrHint({ brand: 'Sony', modelNumber: 'WH-1000XM5' }), 'Read Sony WH-1000XM5');
    assert.equal(ocrHint({ serialNumber: '4127893-A' }), 'Serial read');
    assert.equal(ocrHint(null), null);
    assert.equal(ocrHint({}), null);
  });

  it('keeps a long label to one short line', () => {
    const hint = ocrHint({ brand: 'A very long brand name', modelNumber: 'MODEL-9000-EXTRA' });
    assert.ok(hint);
    assert.ok(hint.length <= 32);
    assert.ok(hint.endsWith('…'));
  });
});

describe('photoStatusBadges', () => {
  it('leads with the read in progress and keeps at most two', () => {
    assert.deepEqual(
      photoStatusBadges({
        reading: true,
        categorySuggested: true,
        nameSuggested: true,
        ocr: 'Read Sony',
      }),
      ['Checking photo', 'Read Sony']
    );
  });

  it('shows a suggestion once the read has finished', () => {
    assert.deepEqual(
      photoStatusBadges({
        reading: false,
        categorySuggested: true,
        nameSuggested: true,
        ocr: null,
      }),
      ['Category suggested', 'Name suggested']
    );
  });
});
