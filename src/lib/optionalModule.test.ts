import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { optionalModule } from './optionalModule';

describe('optionalModule', () => {
  it('returns the loaded module', () => {
    const get = optionalModule(() => ({ ready: true }));
    assert.deepEqual(get(), { ready: true });
  });

  it('returns null instead of throwing when the native module is missing', () => {
    const get = optionalModule<never>(() => {
      throw new Error("Cannot find native module 'ExpoTopicSubscriptionModule'");
    });
    assert.equal(get(), null);
  });

  it('only tries to load once, even after a failure', () => {
    let attempts = 0;
    const get = optionalModule<never>(() => {
      attempts += 1;
      throw new Error('missing');
    });
    get();
    get();
    assert.equal(attempts, 1);
  });
});
