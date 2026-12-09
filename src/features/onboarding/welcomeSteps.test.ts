import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WELCOME_STEPS } from './welcomeSteps';

describe('WELCOME_STEPS', () => {
  it('has a title and body for every step, with unique ids', () => {
    assert.ok(WELCOME_STEPS.length >= 2);
    assert.equal(new Set(WELCOME_STEPS.map((step) => step.id)).size, WELCOME_STEPS.length);
    for (const step of WELCOME_STEPS) {
      assert.ok(step.title.trim().length > 0);
      assert.ok(step.body.trim().length > 0);
    }
  });

  it('does not promise anything that needs an account or the cloud', () => {
    const text = WELCOME_STEPS.map((step) => step.body.toLowerCase()).join(' ');
    assert.doesNotMatch(text, /\bsync\b|\bcloud\b|\bbackup\b/);
  });

  it('describes the on-device protections', () => {
    const guard = WELCOME_STEPS.find((step) => step.id === 'guard');
    assert.ok(guard);
    assert.match(guard.body, /face, fingerprint or passcode/);
    assert.match(guard.body, /Recall Watch/);
    assert.match(guard.body, /stay on the phone/);
  });

  it('names the home figure as cost basis from recorded purchase cost', () => {
    const collection = WELCOME_STEPS.find((step) => step.id === 'collection');
    assert.ok(collection);
    assert.match(collection.body, /Cost basis/);
    assert.match(collection.body, /recorded purchase cost/);
    assert.match(collection.body, /not a market value/);
  });
});
