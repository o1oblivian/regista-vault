import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PACK_DISCLAIMER } from '@/features/records/disclaimers';
import { documentStatusLine } from '@/features/records/documentFiling';
import { parseCsv } from '@/lib/csv';
import type { Asset } from '@/types/asset';

import { buildClaimSummary, buildTaxSummaryCsv, groupHeading } from './claimSummary';
import { claimLine, taxLine, taxSummaryLine } from './taxStatus';

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 'a1',
    name: 'Laptop',
    brand: 'Apple',
    modelNumber: 'A1',
    category: 'tech',
    purchasePrice: 1000,
    currency: 'AUD',
    originalPrice: 1000,
    originalCurrency: 'AUD',
    purchaseDate: '2026-02-01',
    warrantyEndDate: '2027-02-01',
    photoUrl: '',
    location: 'Office',
    status: 'verified',
    specs: {},
    ...overrides,
  };
}

const NONE: ReadonlySet<string> = new Set();

describe('tax status lines', () => {
  it('say nothing when nothing was recorded', () => {
    assert.equal(taxLine(asset()), '');
    assert.equal(claimLine(asset()), '');
    assert.equal(taxSummaryLine(asset()), '');
  });

  it('name the tax for the country, with the amount and how it sits in the price', () => {
    assert.match(taxLine(asset({ gstPaid: 90.91, priceTax: 'included' })), /^GST .*90\.91.* · included$/);
    assert.equal(taxLine(asset({ priceTax: 'extra' })), 'GST · on top');
    assert.match(taxLine(asset({ currency: 'AUD', originalCurrency: 'GBP', originalPrice: 500, gstPaid: 20 })), /^VAT .*20\.00$/);
    assert.match(taxLine(asset({ gstPaid: 20, taxRegion: 'USD' })), /^Sales tax /);
  });

  it('state the claim mark with the business-use share', () => {
    assert.equal(claimLine(asset({ taxClaimable: true })), 'Claimable · 100% business use');
    assert.equal(claimLine(asset({ taxClaimable: true, workUsePct: 60 })), 'Claimable · 60% business use');
    assert.equal(claimLine(asset({ taxClaimable: false, workUsePct: 60 })), '');
  });
});

describe('claimable summary', () => {
  const items = [
    asset({ id: 'a1', name: 'Laptop', taxClaimable: true, workUsePct: 50, originalPrice: 1000, gstPaid: 90.91, priceTax: 'included', recordClass: 'work' }),
    asset({ id: 'a2', name: 'Monitor', taxClaimable: true, originalPrice: 400, purchaseDate: '2026-01-10', recordClass: 'work' }),
    asset({ id: 'a3', name: 'Desk', originalPrice: 700, recordClass: 'work' }),
    asset({ id: 'a4', name: 'Sofa', originalPrice: 900, recordClass: 'personal' }),
    asset({ id: 'u1', name: 'London phone', taxClaimable: true, originalPrice: 300, originalCurrency: 'GBP', gstPaid: 50, workUsePct: 80, recordClass: 'work' }),
  ];

  it('groups only the items the owner marked, by country and the currency paid in, never mixing currencies', () => {
    const summary = buildClaimSummary(items, new Set(['a1', 'u1']));
    assert.equal(summary.itemCount, 3);
    assert.deepEqual(summary.groups.map((group) => group.key), ['AUD|AUD', 'GBP|GBP']);
    assert.equal(summary.workNotMarked, 1, 'the unmarked Work item is counted so a short total is explained');
    assert.equal(groupHeading(summary.groups[0]!), 'Australia · GST · AUD');
    assert.equal(groupHeading(summary.groups[1]!), 'United Kingdom · VAT · GBP');
  });

  it('applies the owner business-use share to the price and the tax, and counts what is missing', () => {
    const [aud, gbp] = buildClaimSummary(items, new Set(['a1', 'u1'])).groups;
    assert.ok(aud && gbp);
    assert.equal(aud.lines.length, 2);
    assert.deepEqual(aud.lines.map((line) => line.asset.id), ['a2', 'a1'], 'oldest purchase first');
    assert.equal(aud.totalPaid, 1400);
    assert.equal(aud.claimableSpend, 900, '50% of 1000 plus 100% of 400');
    assert.equal(aud.taxRecorded, 90.91);
    assert.equal(aud.claimableTax, 45.46);
    assert.equal(aud.withoutTax, 1);
    assert.equal(aud.withoutReceipt, 1);
    assert.equal(gbp.claimableSpend, 240);
    assert.equal(gbp.claimableTax, 40);
    assert.equal(gbp.withoutReceipt, 0);
  });

  it('honours a country chosen for one item over its currency', () => {
    const summary = buildClaimSummary([asset({ taxClaimable: true, taxRegion: 'NZD' })], NONE);
    assert.deepEqual(summary.groups.map((group) => group.key), ['NZD|AUD']);
  });

  it('is empty, not an error, when nothing is marked', () => {
    const summary = buildClaimSummary([asset({ recordClass: 'personal' })], NONE);
    assert.deepEqual(summary, { groups: [], itemCount: 0, workNotMarked: 0 });
  });

  it('exports items, then totals by country and currency, then the standing disclaimer', () => {
    const summary = buildClaimSummary(items, new Set(['a1', 'u1']));
    const rows = parseCsv(buildTaxSummaryCsv(summary, '2026-12-11'));
    assert.equal(rows[0]?.[0], 'Regista tax deductible / claimable summary');
    const header = rows.findIndex((row) => row[0] === 'Country' && row[3] === 'Item');
    assert.ok(header > 0);
    const dataRows = rows.slice(header + 1, header + 4);
    assert.deepEqual(dataRows.map((row) => row[3]), ['Monitor', 'Laptop', 'London phone']);
    assert.deepEqual(dataRows[1]?.slice(0, 3), ['Australia', 'GST', 'AUD']);
    assert.equal(dataRows[1]?.[10], '1000');
    assert.equal(dataRows[1]?.[11], 'Included in price');
    assert.equal(dataRows[1]?.[12], '90.91');
    assert.equal(dataRows[1]?.[13], '50');
    assert.equal(dataRows[1]?.[14], '500');
    assert.equal(dataRows[1]?.[16], 'Yes');
    assert.equal(dataRows[0]?.[12], '', 'a blank tax amount stays blank');
    assert.equal(dataRows[0]?.[16], 'No');
    const totals = rows.findIndex((row) => row[0] === 'Totals by country and currency');
    assert.ok(totals > header);
    assert.deepEqual(rows[totals + 2]?.slice(0, 6), ['Australia', 'GST', 'AUD', '2', '1400', '900']);
    assert.deepEqual(rows[totals + 3]?.slice(0, 6), ['United Kingdom', 'VAT', 'GBP', '1', '300', '240']);
    assert.equal(rows[rows.length - 1]?.[0], PACK_DISCLAIMER);
  });
});

describe('tax on receipts and warranties', () => {
  const claimed = asset({ taxClaimable: true, gstPaid: 12.5, recordClass: 'work' });

  it('adds the claimable mark to a receipt and a warranty, and the tax amount to a receipt only', () => {
    const receipt = documentStatusLine({ kind: 'receipt', fileUri: 'file:///r.jpg' }, claimed);
    assert.match(receipt, /^Receipt · Work · Claimable · GST .*12\.50$/);
    assert.equal(documentStatusLine({ kind: 'warranty', fileUri: 'file:///w.jpg' }, claimed), 'Warranty · Work · Claimable');
    assert.equal(documentStatusLine({ kind: 'manual', fileUri: 'file:///m.pdf' }, claimed), 'Manual · Work');
  });

  it('leaves a record with no tax recorded exactly as it was', () => {
    assert.equal(documentStatusLine({ kind: 'receipt', fileUri: 'file:///r.jpg' }, asset({ recordClass: 'work' })), 'Receipt · Work');
    assert.equal(documentStatusLine({ kind: 'receipt', fileUri: '' }, claimed), 'Receipt · Not filed');
  });
});
