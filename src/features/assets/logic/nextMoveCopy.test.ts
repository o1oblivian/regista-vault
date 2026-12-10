import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset, makeMaintenanceItem } from '@/test/factories';

import { describeNextMove } from './nextMoveCopy';

describe('describeNextMove', () => {
  it('invites a first item and sends the person to the Add screen', () => {
    const copy = describeNextMove({ kind: 'empty' });
    assert.deepEqual(copy.action?.target, { to: 'add' });
  });

  it('words overdue and upcoming services, with correct singular and plural', () => {
    const item = makeMaintenanceItem({ assetName: 'Boiler', title: 'Annual service', assetId: 'a1' });
    assert.match(describeNextMove({ kind: 'service', item, daysUntilDue: -14 }).body, /^Overdue by 14 days\./);
    assert.match(describeNextMove({ kind: 'service', item, daysUntilDue: -1 }).body, /^Overdue by 1 day\./);
    assert.match(describeNextMove({ kind: 'service', item, daysUntilDue: 0 }).body, /^Due today\./);
    assert.match(describeNextMove({ kind: 'service', item, daysUntilDue: 1 }).body, /^Due tomorrow\./);
    assert.match(describeNextMove({ kind: 'service', item, daysUntilDue: 5 }).body, /^Due in 5 days\./);

    const copy = describeNextMove({ kind: 'service', item, daysUntilDue: -3 });
    assert.equal(copy.title, 'Boiler: Annual service');
    assert.equal(copy.label, 'OVERDUE');
    assert.equal(copy.emphasis, 'urgent');
    assert.equal(describeNextMove({ kind: 'service', item, daysUntilDue: 5 }).emphasis, 'calm');
    assert.deepEqual(copy.action?.target, { to: 'asset', assetId: 'a1' });
  });

  it('names the item and the time left for an ending warranty', () => {
    const asset = makeAsset({ name: 'Sony TV' });
    const copy = describeNextMove({ kind: 'warranty', asset, daysRemaining: 0 });
    assert.equal(copy.title, "Sony TV's warranty ends today");
    assert.equal(copy.emphasis, 'urgent');
    assert.equal(describeNextMove({ kind: 'warranty', asset, daysRemaining: 20 }).emphasis, 'calm');
  });

  it('turns a missing proof item into a concrete step with the score', () => {
    const asset = makeAsset({ id: 'a1', name: 'Camera' });
    const copy = describeNextMove({
      kind: 'proof',
      asset,
      score: 35,
      step: { key: 'receipt', label: 'Proof of purchase', hint: 'Scan the receipt or invoice.', points: 30, isDone: false },
    });
    assert.equal(copy.title, 'Camera: proof of purchase');
    assert.match(copy.body, /Scan the receipt or invoice\. Its record is 35 of 100/);
    assert.deepEqual(copy.action?.target, { to: 'proof', assetId: 'a1', proof: 'receipt' });
  });

  it('carries each missing proof type to its card so it can land on the exact upload or field', () => {
    const asset = makeAsset({ id: 'a1' });
    for (const key of ['receipt', 'serial', 'warranty', 'photo', 'provider', 'extras'] as const) {
      const copy = describeNextMove({
        kind: 'proof',
        asset,
        score: 10,
        step: { key, label: key, hint: 'Do it.', points: 5, isDone: false },
      });
      assert.deepEqual(copy.action?.target, { to: 'proof', assetId: 'a1', proof: key });
    }
  });

  it('asks whether a live listing has sold and opens the item', () => {
    const asset = makeAsset({ id: 'a1', name: 'Barista' });
    const copy = describeNextMove({ kind: 'listing', asset });
    assert.equal(copy.label, 'HAS IT SOLD?');
    assert.equal(copy.title, 'Has Barista sold yet?');
    assert.equal(copy.emphasis, 'calm');
    assert.match(copy.body, /Not yet/);
    assert.deepEqual(copy.action?.target, { to: 'asset', assetId: 'a1' });
  });

  it('has no action when everything is in order', () => {
    const copy = describeNextMove({ kind: 'done' });
    assert.equal(copy.action, null);
    assert.equal(copy.emphasis, 'calm');
  });
});
