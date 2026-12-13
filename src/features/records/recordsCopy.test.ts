import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { recordsEmptyCopy } from './recordsCopy';

describe('records list empty copy', () => {
  it('says the same thing for Work and School, naming the file the owner should choose', () => {
    assert.deepEqual(recordsEmptyCopy('work', 'all'), {
      title: 'No work records yet',
      hint: 'File an item as Work / Business when you add or edit it, and it will appear here. Tap + below to add one.',
    });
    assert.deepEqual(recordsEmptyCopy('school', 'all'), {
      title: 'No school records yet',
      hint: 'File an item as School / Kids when you add or edit it, and it will appear here. Tap + below to add one.',
    });
  });

  it('explains how to mark an item when the claimable filter has nothing to show', () => {
    for (const recordClass of ['work', 'school'] as const) {
      const copy = recordsEmptyCopy(recordClass, 'claimable');
      assert.equal(copy.title, 'Nothing marked claimable yet');
      assert.match(copy.hint, /Edit tax & claim/);
      assert.match(copy.hint, /Tax deductible \/ claimable/);
    }
  });
});
