import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WELCOME_STEPS } from './welcomeSteps';

const step = (id: string) => {
  const found = WELCOME_STEPS.find((candidate) => candidate.id === id);
  assert.ok(found, `the ${id} slide exists`);
  return found;
};

describe('WELCOME_STEPS', () => {
  it('is a short tour of three slides, each with a title and a body and its own id', () => {
    assert.equal(WELCOME_STEPS.length, 3);
    assert.equal(new Set(WELCOME_STEPS.map((candidate) => candidate.id)).size, 3);
    for (const candidate of WELCOME_STEPS) {
      assert.ok(candidate.title.trim().length > 0);
      assert.ok(candidate.body.trim().length > 0);
    }
  });

  it('does not promise anything that needs an account or the cloud, because it is shown before sign-in', () => {
    const text = WELCOME_STEPS.map((candidate) => candidate.body.toLowerCase()).join(' ');
    assert.doesNotMatch(text, /\bsync\b|\bcloud\b|\bbackup\b/);
  });

  it('says a scan fills the item in, from a barcode, QR code or serial plate', () => {
    assert.match(step('scan').body, /barcode, QR code or serial plate/);
    assert.match(step('scan').body, /fills itself in/);
  });

  it('names the home figure as cost basis from recorded purchase cost, never as a market value', () => {
    const total = step('total');
    assert.match(total.body, /Cost basis/);
    assert.match(total.body, /recorded purchase cost/);
    assert.match(total.body, /not a market value/);
    assert.match(total.body, /Personal, Work and School/);
  });

  it('names the warranty countdowns, Recall Watch and the PDF and CSV packs', () => {
    const packs = step('packs');
    assert.match(packs.body, /Warranty countdowns/);
    assert.match(packs.body, /Recall Watch/);
    assert.match(packs.body, /PDF or CSV pack/);
  });
});
