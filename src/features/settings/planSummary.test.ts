import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { planScope, planSubtitle } from './planSummary';

describe('plan summary', () => {
  it('says a household plan keeps household categories', () => {
    assert.equal(planScope(false, null, null), 'Household categories.');
  });

  it('says a commercial plan keeps business categories, with the trade and crew when known', () => {
    assert.equal(planScope(true, null, null), 'Business categories and the records pack.');
    assert.equal(planScope(true, 'electrician', 'crew'), 'Electrician · A bigger crew. Business categories and the records pack.');
  });

  it('puts the plan status first and what it covers second', () => {
    assert.equal(planSubtitle('Active · renews 5 Jan 2027', false, null, null), 'Active · renews 5 Jan 2027\nHousehold categories.');
  });

  it('invites a choice when there is no plan yet', () => {
    assert.match(planSubtitle(null, false, null, null), /^See what each plan includes\./);
  });
});
