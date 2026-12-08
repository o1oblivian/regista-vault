import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { daysForDueDate, dueDateForDays } from './dueEntry';

describe('next due date and day count', () => {
  const today = '2026-10-01';

  it('keeps a day count and a calendar date on the same day, including today', () => {
    assert.equal(dueDateForDays(today, 0), today);
    assert.equal(daysForDueDate(today, today), 0);
    assert.equal(dueDateForDays(today, 91), '2026-12-31');
    assert.equal(daysForDueDate(today, '2026-12-31'), 91);
    assert.equal(daysForDueDate(today, '2027-10-01'), 365);
  });

  it('rejects a past date and a date that is not real', () => {
    assert.equal(daysForDueDate(today, '2026-09-30'), null);
    assert.equal(daysForDueDate(today, '2026-02-31'), null);
    assert.equal(daysForDueDate(today, ''), null);
  });
});
