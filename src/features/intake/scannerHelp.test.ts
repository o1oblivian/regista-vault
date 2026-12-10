import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { nextZoomStep, STALL_MS, stallHint, ZOOM_STEPS } from './scannerHelp';

describe('nextZoomStep', () => {
  it('walks through the presets and wraps back to no zoom', () => {
    assert.equal(nextZoomStep(0), 1);
    assert.equal(nextZoomStep(1), 2);
    assert.equal(nextZoomStep(ZOOM_STEPS.length - 1), 0);
  });

  it('treats a bad index as the start', () => {
    assert.equal(nextZoomStep(-1), 0);
    assert.equal(nextZoomStep(99), 0);
    assert.equal(nextZoomStep(1.5), 0);
    assert.equal(nextZoomStep(Number.NaN), 0);
  });
});

describe('ZOOM_STEPS', () => {
  it('starts unzoomed and only ever asks for a share of the lens range', () => {
    assert.equal(ZOOM_STEPS[0].value, 0);
    for (const step of ZOOM_STEPS) {
      assert.ok(step.value >= 0 && step.value <= 1, step.label);
      assert.ok(step.label.length > 0);
    }
    const values = ZOOM_STEPS.map((step) => step.value);
    assert.deepEqual(values, [...values].sort((a, b) => a - b), 'presets rise');
  });
});

describe('stallHint', () => {
  it('waits long enough that a normal scan never sees it', () => {
    assert.ok(STALL_MS >= 5000);
  });

  it('tells a code-only scanner how to hold the code', () => {
    const hint = stallHint(false);
    assert.match(hint, /code flat/i);
    assert.match(hint, /zoom/i);
  });

  it('tells a scanner that also reads the label to keep the label in view', () => {
    const hint = stallHint(true);
    assert.match(hint, /label flat/i);
    assert.match(hint, /zoom/i);
  });
});
