import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { answersToParams, missingStepForPlan, parseOnboardingAccount, readOnboardingAnswers } from './onboardingParams';

describe('onboarding answers', () => {
  it('reads only known values, and takes the first of a repeated one', () => {
    assert.deepEqual(readOnboardingAnswers({ account: 'business', trade: ['plumber', 'farmer'], crew: 'crew' }), {
      account: 'business',
      trade: 'plumber',
      crew: 'crew',
    });
    assert.deepEqual(readOnboardingAnswers({ account: 'dual', trade: 'astronaut', crew: 'fleet' }), {
      account: null,
      trade: 'astronaut',
      crew: null,
    });
    assert.equal(readOnboardingAnswers({ trade: '  a  ' }).trade, null);
    assert.equal(readOnboardingAnswers({ trade: '  Cafe  ' }).trade, 'Cafe');
    assert.equal(parseOnboardingAccount('personal'), 'personal');
    assert.equal(parseOnboardingAccount('residential'), null);
  });

  it('sends the plan and finish steps back to the earlier step they are missing', () => {
    assert.equal(missingStepForPlan({ account: null, trade: null, crew: null }), '/account-type');
    assert.equal(missingStepForPlan({ account: 'business', trade: null, crew: null }), '/trade');
    assert.equal(missingStepForPlan({ account: 'business', trade: 'electrician', crew: null }), '/trade');
    assert.equal(missingStepForPlan({ account: 'business', trade: 'electrician', crew: 'individual' }), null);
  });

  it('needs no trade or crew for a Residential account', () => {
    assert.equal(missingStepForPlan({ account: 'personal', trade: null, crew: null }), null);
  });

  it('carries the answers on, and drops a trade or crew from a Residential account', () => {
    assert.deepEqual(answersToParams({ account: 'business', trade: 'shop', crew: 'crew' }), {
      account: 'business',
      trade: 'shop',
      crew: 'crew',
    });
    assert.deepEqual(answersToParams({ account: 'personal', trade: 'shop', crew: 'crew' }), { account: 'personal' });
    assert.deepEqual(answersToParams({ account: null, trade: null, crew: null }), {});
  });
});
