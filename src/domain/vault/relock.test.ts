import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RELOCK_AFTER_MS, shouldRelock } from './relock';

describe('shouldRelock', () => {
  it('stays open for a quick switch away', () => {
    assert.equal(shouldRelock(1000, 1000 + RELOCK_AFTER_MS - 1), false);
  });

  it('locks once the app has been away for the grace period', () => {
    assert.equal(shouldRelock(1000, 1000 + RELOCK_AFTER_MS), true);
    assert.equal(shouldRelock(1000, 1000 + RELOCK_AFTER_MS * 10), true);
  });

  it('does nothing when the app never left the foreground', () => {
    assert.equal(shouldRelock(null, 999_999_999), false);
  });

  it('honours a custom grace period', () => {
    assert.equal(shouldRelock(0, 5000, 5000), true);
    assert.equal(shouldRelock(0, 4999, 5000), false);
  });
});
