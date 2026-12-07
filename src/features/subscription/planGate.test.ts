import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { planGate } from './planGate';

const PLAN = { tierId: 'RESIDENTIAL_SINGLE' };

describe('plan gate for adding items', () => {
  it('asks a signed-in account with no plan to subscribe first', () => {
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true }), 'needed');
  });

  it('lets an account with a plan add', () => {
    assert.equal(planGate({ authStatus: 'signedIn', plan: PLAN, canChoose: true }), 'open');
  });

  it('waits rather than flashing the plan screen while the session or plan loads', () => {
    assert.equal(planGate({ authStatus: 'loading', plan: null, canChoose: true }), 'checking');
    assert.equal(planGate({ authStatus: 'signedIn', plan: undefined, canChoose: true }), 'checking');
  });

  it('leaves a phone with nobody signed in alone, since a plan needs an account', () => {
    assert.equal(planGate({ authStatus: 'signedOut', plan: null, canChoose: true }), 'open');
  });

  it('never locks people out in a build where no plan can be chosen', () => {
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: false }), 'open');
  });
});
