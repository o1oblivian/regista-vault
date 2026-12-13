import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createListeners } from './listeners';

describe('createListeners', () => {
  it('tells every subscriber when something changed', () => {
    const { subscribe, notify } = createListeners();
    const calls: string[] = [];
    subscribe(() => calls.push('a'));
    subscribe(() => calls.push('b'));
    notify();
    assert.deepEqual(calls, ['a', 'b']);
  });

  it('stops telling a subscriber that unsubscribed', () => {
    const { subscribe, notify } = createListeners();
    let count = 0;
    const unsubscribe = subscribe(() => {
      count += 1;
    });
    notify();
    unsubscribe();
    notify();
    assert.equal(count, 1);
  });

  it('keeps separate stores apart', () => {
    const first = createListeners();
    const second = createListeners();
    let heard = 0;
    first.subscribe(() => {
      heard += 1;
    });
    second.notify();
    assert.equal(heard, 0);
  });
});
