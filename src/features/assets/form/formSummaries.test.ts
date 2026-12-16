import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { filingSummary, identitySummary, proofSummary, serviceSummary, specsSummary, taxAndClaimSummary, warrantySummary } from './formSummaries';
import { emptyFormValues, newSpecRow } from './formValues';

describe('closed form section summaries', () => {
  it('say Optional when there is nothing in a section', () => {
    const values = emptyFormValues();
    assert.equal(identitySummary(values), 'Optional');
    assert.equal(specsSummary(values), 'Optional');
  });

  it('name the missing filing instead of calling it optional, because a record is always filed', () => {
    assert.equal(filingSummary(emptyFormValues()), 'Choose how to file');
    assert.equal(filingSummary({ ...emptyFormValues(), recordClass: 'personal' }), 'Personal');
  });

  it('follow the country whose tax applies, and show the claim mark and business use', () => {
    const claim = { ...emptyFormValues(), currency: 'GBP', gstPaid: '20', priceTax: 'included' as const, taxClaimable: true, workUsePct: '60', recordClass: 'work' as const };
    assert.equal(filingSummary(claim), 'VAT included · VAT 20 · Claimable 60% · Work / Business');
    assert.equal(taxAndClaimSummary(claim), 'VAT included · VAT 20 · Claimable 60% · Work / Business');
    assert.equal(
      taxAndClaimSummary({ ...claim, replacementValue: '900', actualCashValue: '400' }),
      'VAT included · VAT 20 · Claimable 60% · Work / Business · Replace 900 · Worth 400',
    );
    // A different country chosen for this one item wins over the currency.
    assert.match(filingSummary({ ...claim, taxRegion: 'USD' }), /^sales tax included · sales tax 20/);
  });

  it('list what is filled in, in order', () => {
    const values = { ...emptyFormValues(), brand: 'LG', modelNumber: 'C3', serialNumber: 'SN1' };
    assert.equal(identitySummary(values), 'LG · C3 · Serial SN1');

    // The store has its own field beside the purchase date, so the filing line does not repeat it.
    const filing = { ...emptyFormValues(), store: 'JB Hi-Fi', gstPaid: '163.55', recordClass: 'work' as const };
    assert.match(filingSummary(filing), /^GST 163\.55 · /);
    assert.doesNotMatch(filingSummary(filing), /JB Hi-Fi/);
  });

  it('state the warranty end and the service rhythm', () => {
    assert.match(warrantySummary(emptyFormValues()), /^Ends /);
    assert.equal(warrantySummary({ ...emptyFormValues(), warrantyEndDate: '' }), 'Pick an end date');
    assert.equal(serviceSummary(emptyFormValues()), 'Not scheduled');
    assert.equal(serviceSummary({ ...emptyFormValues(), maintenanceIntervalDays: '180' }), 'Every 180 days');
    assert.match(serviceSummary({ ...emptyFormValues(), nextServiceDate: '2026-12-20' }), /9:00 AM$/);
    assert.match(serviceSummary({ ...emptyFormValues(), nextServiceDate: '2026-12-20', nextServiceTime: '14:07' }), /2:07 PM$/);
  });

  it('count only complete spec rows, and name the proof attached', () => {
    const values = { ...emptyFormValues(), specs: [newSpecRow('Screen', '65in'), newSpecRow('Panel', '')] };
    assert.equal(specsSummary(values), '1 added');
    assert.equal(proofSummary(emptyFormValues()), 'None attached yet');
    assert.equal(proofSummary({ ...emptyFormValues(), receiptUri: 'file://r', warrantyCardUri: 'file://w' }), 'Receipt · Warranty card');
  });
});
