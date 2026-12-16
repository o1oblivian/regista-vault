import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { planHasLiveSync } from './liveSync';

describe('live multi-device sync', () => {
  it('stays off for a free account and for every single-seat plan', () => {
    assert.equal(planHasLiveSync(null), false);
    assert.equal(planHasLiveSync(undefined), false);
    assert.equal(planHasLiveSync('RESIDENTIAL_SINGLE'), false);
    assert.equal(planHasLiveSync('INDUSTRIAL_SOLO'), false);
  });

  it('is on for Residential Duo and Commercial Fleet', () => {
    assert.equal(planHasLiveSync('RESIDENTIAL_DUO'), true);
    assert.equal(planHasLiveSync('INDUSTRIAL_FLEET'), true);
  });
});
