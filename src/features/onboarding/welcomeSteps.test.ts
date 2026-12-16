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

  it('does not say the items are already synced or stored in the cloud', () => {
    const text = WELCOME_STEPS.map((candidate) => candidate.body.toLowerCase()).join(' ');
    assert.doesNotMatch(text, /\bsync\b|\bcloud\b/);
  });

  it('says a receipt can fill in the store, the date and the total, and a scan still can', () => {
    const scan = step('scan');
    assert.match(scan.body, /photo or PDF/);
    assert.match(scan.body, /store, the date and the total/);
    assert.match(scan.body, /barcode, QR code or serial plate/);
  });

  it('names the home figure as cost basis from recorded purchase cost, never as a market value', () => {
    const total = step('total');
    assert.match(total.body, /Cost basis/);
    assert.match(total.body, /recorded purchase cost/);
    assert.match(total.body, /not a market value/);
    assert.match(total.body, /Personal, Work and School/);
  });

  it('names the record pack, a backup a free account can keep, and the warnings', () => {
    const packs = step('packs');
    assert.match(packs.body, /record pack for an insurer or a buyer/);
    assert.match(packs.body, /free account can keep a backup/);
    assert.match(packs.body, /Warranty countdowns/);
    assert.match(packs.body, /Recall Watch/);
  });
});
