import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BAND_FRACTION, CONTINUOUS, SWEEP_MS, sweepRunMs, sweepTravel } from './scanSweepMath';

describe('sweepTravel', () => {
  it('keeps the whole band inside the frame at the bottom of its travel', () => {
    assert.equal(sweepTravel(100) + 100 * BAND_FRACTION, 100);
  });

  it('is zero for an unmeasured or negative frame', () => {
    assert.equal(sweepTravel(0), 0);
    assert.equal(sweepTravel(-20), 0);
  });

  it('keeps a thinner beam inside the frame', () => {
    assert.equal(sweepTravel(100, 0.16) + 16, 100);
  });
});

describe('sweepRunMs', () => {
  it('lasts one sweep per pass', () => {
    assert.equal(sweepRunMs(1), SWEEP_MS);
    assert.equal(sweepRunMs(3), SWEEP_MS * 3);
  });

  it('never ends for a continuous scan', () => {
    assert.equal(sweepRunMs(CONTINUOUS), null);
  });
});
