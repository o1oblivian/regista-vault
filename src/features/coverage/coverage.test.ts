import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { coverageOf, rankCoverage, summarizeCoverage } from '@/features/coverage/coverageStatus';
import { makeAsset } from '@/test/factories';

const TODAY = '2026-10-24';

describe('coverageOf', () => {
  it('calls a warranty far from its end covered', () => {
    const s = coverageOf({ warrantyEndDate: '2028-10-24' }, TODAY);
    assert.equal(s.warranty, 'covered');
    assert.equal(s.needsAction, false);
  });

  it('flags a warranty ending within 90 days, including the boundary and today', () => {
    assert.equal(coverageOf({ warrantyEndDate: '2027-01-22' }, TODAY).warranty, 'ending');
    assert.equal(coverageOf({ warrantyEndDate: '2027-01-23' }, TODAY).warranty, 'covered');
    const today = coverageOf({ warrantyEndDate: TODAY }, TODAY);
    assert.equal(today.warranty, 'ending');
    assert.equal(today.warrantyLabel, 'Ends today');
    assert.equal(today.needsAction, true);
  });

  it('marks a lapsed warranty expired without asking for action', () => {
    const s = coverageOf({ warrantyEndDate: '2026-10-23' }, TODAY);
    assert.equal(s.warranty, 'expired');
    assert.equal(s.needsAction, false);
  });

  it('treats a missing or impossible date as unknown rather than throwing', () => {
    assert.equal(coverageOf({ warrantyEndDate: '' }, TODAY).warranty, 'unknown');
    assert.equal(coverageOf({ warrantyEndDate: '2026-02-31' }, TODAY).warranty, 'unknown');
  });

  it('reads the service schedule: none, ok, soon and overdue', () => {
    const base = { warrantyEndDate: '2030-01-01' };
    assert.equal(coverageOf(base, TODAY).service, 'none');
    assert.equal(coverageOf({ ...base, nextServiceDate: '2027-02-01' }, TODAY).service, 'ok');
    assert.equal(coverageOf({ ...base, nextServiceDate: '2026-11-23' }, TODAY).service, 'soon');
    const overdue = coverageOf({ ...base, nextServiceDate: '2026-10-20' }, TODAY);
    assert.equal(overdue.service, 'overdue');
    assert.equal(overdue.serviceLabel, 'Service overdue by 4d');
    assert.equal(overdue.needsAction, true);
  });
});

describe('rankCoverage and summarizeCoverage', () => {
  const assets = [
    makeAsset({ id: 'ok', name: 'Fine', warrantyEndDate: '2030-01-01' }),
    makeAsset({ id: 'old', name: 'Old', warrantyEndDate: '2025-01-01' }),
    makeAsset({ id: 'end', name: 'Ending', warrantyEndDate: '2026-12-01' }),
    makeAsset({ id: 'svc', name: 'Overdue', warrantyEndDate: '2030-01-01', nextServiceDate: '2026-09-01' }),
  ];

  it('puts overdue service first, then ending warranties, then the rest', () => {
    const order = rankCoverage(assets, TODAY).map((row) => row.asset.id);
    assert.deepEqual(order, ['svc', 'end', 'old', 'ok']);
  });

  it('counts each state once', () => {
    const summary = summarizeCoverage(rankCoverage(assets, TODAY));
    assert.deepEqual(summary, { covered: 2, ending: 1, expired: 1, unknown: 0, serviceOverdue: 1, serviceSoon: 0 });
  });
});
