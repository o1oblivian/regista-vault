import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  commercialPlanUpsellCopy,
  liveSyncUpsellCopy,
  seatUpsellCopy,
  seatUpsellKind,
  upsellGroup,
} from './planUpsell';

describe('plan upsell copy', () => {
  it('points household seats and sync at Duo, and crew at Fleet', () => {
    assert.equal(seatUpsellKind(false), 'partner');
    assert.equal(seatUpsellKind(true), 'crew');
    assert.equal(upsellGroup(false), 'residential');
    assert.equal(upsellGroup(true), 'industrial');
    assert.match(seatUpsellCopy('partner').message, /Duo/);
    assert.match(seatUpsellCopy('crew').message, /Fleet/);
    assert.match(liveSyncUpsellCopy('partner').title, /Duo/);
    assert.match(liveSyncUpsellCopy('crew').title, /Fleet/);
    assert.match(commercialPlanUpsellCopy().message, /Commercial Solo/);
  });
});
