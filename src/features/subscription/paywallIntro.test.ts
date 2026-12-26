import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { shouldOfferOnboardingPaywall, type OnboardingPaywallOffer } from './paywallIntro';

function offer(overrides: Partial<OnboardingPaywallOffer> = {}): OnboardingPaywallOffer {
  return {
    gate: 'done',
    effectiveTierId: null,
    alreadySeen: false,
    paywallAvailable: true,
    route: '(tabs)',
    ...overrides,
  };
}

describe('shouldOfferOnboardingPaywall', () => {
  it('offers the hosted paywall once to someone with no plan after setup finishes on the main tabs', () => {
    assert.equal(shouldOfferOnboardingPaywall(offer()), true);
  });

  it('never offers it to subscribers or accounts that inherit a plan', () => {
    assert.equal(shouldOfferOnboardingPaywall(offer({ effectiveTierId: 'RESIDENTIAL_DUO' })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ effectiveTierId: 'INDUSTRIAL_FLEET' })), false);
  });

  it('waits while the plan, preference, or setup gate is still loading', () => {
    assert.equal(shouldOfferOnboardingPaywall(offer({ effectiveTierId: undefined })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ alreadySeen: undefined })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ gate: 'checking' })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ gate: 'welcome' })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ gate: 'required' })), false);
  });

  it('stays closed once it has been shown, inside setup, or when the build cannot present it', () => {
    assert.equal(shouldOfferOnboardingPaywall(offer({ alreadySeen: true })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ route: '(onboarding)' })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ route: 'subscription' })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ route: undefined })), false);
    assert.equal(shouldOfferOnboardingPaywall(offer({ paywallAvailable: false })), false);
  });
});
