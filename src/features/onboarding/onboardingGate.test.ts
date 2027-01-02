import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { decideGate, gateRedirect, type GateInput } from './onboardingGate';

const base: GateInput = {
  authReady: true,
  signedIn: true,
  localOnly: false,
  guestCompleted: false,
  local: null,
  remote: 'pending',
};
const gate = (over: Partial<GateInput>) => decideGate({ ...base, ...over });

describe('onboarding gate', () => {
  it('waits for the saved session and the saved profile before deciding', () => {
    assert.equal(gate({ authReady: false }), 'checking');
    assert.equal(gate({ local: undefined }), 'checking');
  });

  it('sends nobody-signed-in to the welcome screen on launch, and into setup once they continue without an account', () => {
    assert.equal(gate({ signedIn: false, guestCompleted: undefined }), 'welcome');
    assert.equal(gate({ signedIn: false, guestCompleted: false }), 'welcome');
    assert.equal(gate({ signedIn: false, guestCompleted: false, localOnly: true }), 'required');
  });

  it('returns to the welcome screen on the next launch even after a guest finished setup', () => {
    assert.equal(gate({ signedIn: false, guestCompleted: true, localOnly: false }), 'welcome');
    assert.equal(gate({ signedIn: false, guestCompleted: true, localOnly: true }), 'done');
  });

  it('lets a completed account through without asking the server', () => {
    assert.equal(gate({ local: true, remote: 'pending' }), 'done');
  });

  it('keeps a new account on the setup screens', () => {
    assert.equal(gate({ local: null, remote: 'incomplete' }), 'required');
    assert.equal(gate({ local: false, remote: 'incomplete' }), 'required');
  });

  it('waits for the server before sending a returning account to setup', () => {
    assert.equal(gate({ local: null, remote: 'pending' }), 'checking');
  });

  it('opens an account the server says is complete, such as one set up on another phone', () => {
    assert.equal(gate({ local: null, remote: 'completed' }), 'done');
    assert.equal(gate({ local: false, remote: 'completed' }), 'done');
  });

  it('never opens the home screen for an unfinished account because the lookup failed', () => {
    assert.equal(gate({ local: null, remote: 'unknown' }), 'required');
    assert.equal(gate({ local: false, remote: 'unknown' }), 'required');
  });

  it('ignores "continue without an account" once someone is signed in', () => {
    assert.equal(gate({ localOnly: true, local: false, remote: 'incomplete' }), 'required');
  });
});

describe('onboarding redirects', () => {
  it('sends an unfinished account to account setup from the home screen and from any screen', () => {
    assert.equal(gateRedirect('required', '(tabs)'), '/account-type');
    assert.equal(gateRedirect('required', 'asset'), '/account-type');
    assert.equal(gateRedirect('required', '(auth)'), '/account-type');
    assert.equal(gateRedirect('required', undefined), '/account-type');
  });

  it('leaves the setup screens alone while setup is unfinished', () => {
    assert.equal(gateRedirect('required', '(onboarding)'), null);
  });

  it('sends nobody-signed-in to the welcome screen, and out of setup', () => {
    assert.equal(gateRedirect('welcome', '(tabs)'), '/welcome');
    assert.equal(gateRedirect('welcome', '(onboarding)'), '/welcome');
    assert.equal(gateRedirect('welcome', '(auth)'), null);
  });

  it('keeps the email link, password reset and terms screens reachable', () => {
    for (const gateName of ['welcome', 'required'] as const) {
      assert.equal(gateRedirect(gateName, 'auth'), null);
      assert.equal(gateRedirect(gateName, 'new-password'), null);
      assert.equal(gateRedirect(gateName, 'terms'), null);
    }
  });

  it('sends a finished account out of the welcome and setup screens, and does nothing elsewhere', () => {
    assert.equal(gateRedirect('done', '(onboarding)'), '/(tabs)');
    assert.equal(gateRedirect('done', '(auth)'), '/(tabs)');
    assert.equal(gateRedirect('done', '(tabs)'), null);
    assert.equal(gateRedirect('done', 'asset'), null);
  });

  it('does not move anyone while the check is running', () => {
    assert.equal(gateRedirect('checking', '(tabs)'), null);
    assert.equal(gateRedirect('checking', '(onboarding)'), null);
  });
});
