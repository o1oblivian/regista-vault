import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isStandardWarrantyLeads,
  parseWarrantyReminderLeads,
  toggleWarrantyLead,
  warrantyLeadsFor,
} from './warrantyReminders';

describe('warranty reminder days', () => {
  it('keeps only an item whose days differ from 14 and 3', () => {
    const saved = parseWarrantyReminderLeads(JSON.stringify({ a: [14, 3], b: [7, 1], c: 'nope' }));
    assert.deepEqual(saved, { b: [7, 1] });
    assert.deepEqual(warrantyLeadsFor(saved, 'a'), [14, 3]);
    assert.deepEqual(warrantyLeadsFor(saved, 'b'), [7, 1]);
    assert.equal(isStandardWarrantyLeads([14, 3]), true);
  });

  it('turns a day on and off, and refuses to clear the last day', () => {
    assert.deepEqual(toggleWarrantyLead([14, 3], 7), [14, 7, 3]);
    assert.deepEqual(toggleWarrantyLead([14, 7, 3], 7), [14, 3]);
    assert.deepEqual(toggleWarrantyLead([3], 3), [3]);
  });
});
