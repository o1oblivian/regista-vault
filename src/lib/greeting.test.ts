import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { greetingForHour } from './greeting';

describe('greetingForHour', () => {
  it('follows the day', () => {
    assert.equal(greetingForHour(5), 'Good morning');
    assert.equal(greetingForHour(11), 'Good morning');
    assert.equal(greetingForHour(12), 'Good afternoon');
    assert.equal(greetingForHour(16), 'Good afternoon');
    assert.equal(greetingForHour(17), 'Good evening');
    assert.equal(greetingForHour(23), 'Good evening');
  });

  it('reads the small hours as evening, not morning', () => {
    assert.equal(greetingForHour(0), 'Good evening');
    assert.equal(greetingForHour(4), 'Good evening');
  });
});
