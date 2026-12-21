import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { setupStepPlan } from './setupSteps';

describe('setup steps', () => {
  it('asks for the receipt and the warranty card when neither was saved with the item', () => {
    assert.deepEqual(setupStepPlan(false, false, false), {
      receipt: 1,
      details: null,
      warranty: 2,
      maintenance: 3,
      claim: 4,
    });
  });

  it('leaves off a receipt or warranty card that was already attached on Review', () => {
    assert.deepEqual(setupStepPlan(true, false, true), {
      receipt: null,
      details: 1,
      warranty: 2,
      maintenance: 3,
      claim: 4,
    });
    assert.deepEqual(setupStepPlan(false, true, false), {
      receipt: 1,
      details: null,
      warranty: null,
      maintenance: 2,
      claim: 3,
    });
    assert.deepEqual(setupStepPlan(true, true, true), {
      receipt: null,
      details: 1,
      warranty: null,
      maintenance: 2,
      claim: 3,
    });
  });
});
