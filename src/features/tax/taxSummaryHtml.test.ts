import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PACK_DISCLAIMER } from '@/features/records/disclaimers';
import { makeAsset } from '@/test/factories';

import { buildClaimSummary } from './claimSummary';
import { buildTaxSummaryHtml } from './taxSummaryHtml';

const laptop = makeAsset({
  id: 'laptop',
  name: 'Work laptop',
  serialNumber: 'SN-1',
  store: 'JB Hi-Fi',
  purchaseDate: '2026-03-04',
  warrantyEndDate: '2027-03-04',
  purchasePrice: 1800,
  originalPrice: 1800,
  taxClaimable: true,
  gstPaid: 163.64,
  recordClass: 'work',
});

describe('buildTaxSummaryHtml', () => {
  it('keeps the item schedule and the tax section as separate tables', () => {
    const html = buildTaxSummaryHtml({
      schedule: [laptop],
      summary: buildClaimSummary([laptop], new Set(['laptop'])),
      generatedOn: '2026-12-22',
      scopeLabel: 'All items',
    });
    const scheduleAt = html.indexOf('Item schedule');
    const taxAt = html.indexOf('Tax deductible / claimable');
    assert.ok(scheduleAt > 0 && taxAt > scheduleAt);
    assert.match(html, /Work laptop/);
    assert.match(html, /In warranty/);
    assert.match(html, /JB Hi-Fi/);
    assert.equal(html.includes(PACK_DISCLAIMER), true);
    assert.equal((html.match(/<table/g) ?? []).length >= 2, true);
  });
});
