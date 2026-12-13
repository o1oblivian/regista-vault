import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildProfileFields, crewSizeForTier, parseProfileFields, planTierForId } from './profileFields';

describe('profile fields', () => {
  it('maps every plan to the tier name the profile uses', () => {
    assert.equal(planTierForId('RESIDENTIAL_SINGLE'), 'residential_solo');
    assert.equal(planTierForId('RESIDENTIAL_DUO'), 'residential_duo');
    assert.equal(planTierForId('INDUSTRIAL_SOLO'), 'commercial_solo');
    assert.equal(planTierForId('INDUSTRIAL_FLEET'), 'commercial_fleet');
    assert.equal(planTierForId(null), null);
  });

  it('builds a commercial profile with its trade, crew and plan', () => {
    assert.deepEqual(
      buildProfileFields({ account: 'business', trade: 'electrician', crew: 'individual', tierId: 'INDUSTRIAL_SOLO' }),
      { accountType: 'commercial', commercialTrade: 'electrician', crewTier: 'solo', planTier: 'commercial_solo' }
    );
    assert.equal(
      buildProfileFields({ account: 'business', trade: 'builder', crew: 'crew', tierId: null }).crewTier,
      'crew'
    );
  });

  it('keeps a residential profile free of any trade or crew, even if one was picked first', () => {
    assert.deepEqual(
      buildProfileFields({ account: 'personal', trade: 'plumber', crew: 'crew', tierId: 'RESIDENTIAL_DUO' }),
      { accountType: 'residential', commercialTrade: null, crewTier: null, planTier: 'residential_duo' }
    );
  });

  it('saves the words typed for Other, trimmed', () => {
    assert.equal(
      buildProfileFields({ account: 'business', trade: '  Landscaper  ', crew: 'individual', tierId: null }).commercialTrade,
      'Landscaper'
    );
    assert.equal(buildProfileFields({ account: 'business', trade: 'a', crew: 'individual', tierId: null }).commercialTrade, null);
  });

  it('leaves the plan empty when it was skipped', () => {
    assert.equal(buildProfileFields({ account: 'personal', trade: null, crew: null, tierId: null }).planTier, null);
  });

  it('reads a row back, dropping anything it does not recognise', () => {
    assert.deepEqual(
      parseProfileFields({ account_type: 'commercial', commercial_trade: 'farmer', crew_tier: 'solo', plan_tier: 'commercial_solo' }),
      { accountType: 'commercial', commercialTrade: 'farmer', crewTier: 'solo', planTier: 'commercial_solo' }
    );
    assert.deepEqual(parseProfileFields({ account_type: 'dual', commercial_trade: 'astronaut', crew_tier: 'fleet', plan_tier: 'gold' }), {
      accountType: null,
      commercialTrade: 'astronaut',
      crewTier: null,
      planTier: null,
    });
    assert.equal(parseProfileFields({ commercial_trade: ' x ' }).commercialTrade, null);
  });

  it('turns a crew tier back into the crew size the app uses', () => {
    assert.equal(crewSizeForTier('solo'), 'individual');
    assert.equal(crewSizeForTier('crew'), 'crew');
    assert.equal(crewSizeForTier(null), null);
  });
});
