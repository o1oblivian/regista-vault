import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  parseBusinessTrade,
  parseCommercialTrade,
  parseCrewSize,
  planForCrew,
  preferenceTradeFor,
  tradeForContinue,
  tradeLabel,
} from './businessProfile';

describe('business profile', () => {
  it('reads a known trade and ignores anything else', () => {
    assert.equal(parseBusinessTrade('electrician'), 'electrician');
    assert.equal(parseBusinessTrade('farmer'), 'farmer');
    assert.equal(parseBusinessTrade('warehouse'), 'warehouse');
    assert.equal(parseBusinessTrade('both'), null);
    assert.equal(parseBusinessTrade(undefined), null);
  });

  it('keeps a typed trade, and drops one that is too short', () => {
    assert.equal(parseCommercialTrade('electrician'), 'electrician');
    assert.equal(parseCommercialTrade('  Landscaper  '), 'Landscaper');
    assert.equal(parseCommercialTrade('a'), null);
    assert.equal(parseCommercialTrade('   '), null);
    assert.equal(parseCommercialTrade('x'.repeat(81)), null);
    assert.equal(tradeForContinue('plumber', 'ignored'), 'plumber');
    assert.equal(tradeForContinue('other', '  '), null);
    assert.equal(tradeForContinue('other', 'a'), null);
    assert.equal(tradeForContinue('other', '  Cafe  '), 'Cafe');
    assert.equal(tradeForContinue(null, 'Cafe'), null);
    assert.equal(preferenceTradeFor('Landscaper'), 'other');
    assert.equal(preferenceTradeFor('plumber'), 'plumber');
    assert.equal(tradeLabel('electrician'), 'Electrician');
    assert.equal(tradeLabel('Detailing'), 'Detailing');
  });

  it('reads who will use it, and maps that to a commercial plan', () => {
    assert.equal(parseCrewSize('individual'), 'individual');
    assert.equal(parseCrewSize('crew'), 'crew');
    assert.equal(parseCrewSize('fleet'), null);
    assert.equal(planForCrew('individual'), 'INDUSTRIAL_SOLO');
    assert.equal(planForCrew('crew'), 'INDUSTRIAL_FLEET');
  });
});
