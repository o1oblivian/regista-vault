import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { upcQuota } from './upcQuota';

describe('upcQuota', () => {
  it('uses the free plan without a key, whatever plan is named', () => {
    assert.deepEqual(upcQuota('lookup', false), { kindLimit: 100, totalLimit: 100 });
    assert.deepEqual(upcQuota('search', false, 'pro'), { kindLimit: 40, totalLimit: 100 });
  });

  it('assumes the smaller paid plan when there is a key', () => {
    assert.deepEqual(upcQuota('lookup', true), { kindLimit: 20_000, totalLimit: null });
    assert.deepEqual(upcQuota('search', true, 'unknown'), { kindLimit: 2_000, totalLimit: null });
  });

  it('uses the PRO limits when that plan is named', () => {
    assert.deepEqual(upcQuota('lookup', true, ' PRO '), { kindLimit: 150_000, totalLimit: null });
    assert.deepEqual(upcQuota('search', true, 'pro'), { kindLimit: 20_000, totalLimit: null });
  });
});
