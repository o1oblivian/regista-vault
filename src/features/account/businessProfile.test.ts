import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseBusinessTrade, parseCrewSize, planForCrew } from './businessProfile';

describe('business profile', () => {
  it('reads a known trade and ignores anything else', () => {
    assert.equal(parseBusinessTrade('electrician'), 'electrician');
    assert.equal(parseBusinessTrade('farmer'), 'farmer');
    assert.equal(parseBusinessTrade('warehouse'), 'warehouse');
    assert.equal(parseBusinessTrade('both'), null);
    assert.equal(parseBusinessTrade(undefined), null);
  });

  it('reads who will use it, and maps that to a commercial plan', () => {
    assert.equal(parseCrewSize('individual'), 'individual');
    assert.equal(parseCrewSize('crew'), 'crew');
    assert.equal(parseCrewSize('fleet'), null);
    assert.equal(planForCrew('individual'), 'INDUSTRIAL_SOLO');
    assert.equal(planForCrew('crew'), 'INDUSTRIAL_FLEET');
  });
});
