import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inTaxYear, taxYearOf, taxYearsOf } from './taxYear';

describe('tax year', () => {
  it('runs 1 July to 30 June for Australia', () => {
    assert.deepEqual(taxYearOf('2026-07-01', 'AUD'), { key: '2026-27', label: '2026–27', start: '2026-07-01', end: '2027-06-30' });
    assert.equal(taxYearOf('2026-06-30', 'AUD')?.key, '2025-26');
    assert.equal(taxYearOf('2026-01-10', 'AUD')?.key, '2025-26');
    assert.equal(taxYearOf('2026-12-15', 'AUD')?.key, '2026-27');
  });

  it('starts on 6 April in the United Kingdom and on 1 April in New Zealand and India', () => {
    assert.equal(taxYearOf('2026-04-05', 'GBP')?.key, '2025-26');
    assert.equal(taxYearOf('2026-04-06', 'GBP')?.key, '2026-27');
    assert.equal(taxYearOf('2026-03-31', 'NZD')?.key, '2025-26');
    assert.equal(taxYearOf('2026-04-01', 'INR')?.key, '2026-27');
  });

  it('uses the calendar year anywhere it does not know better', () => {
    assert.deepEqual(taxYearOf('2026-12-31', 'USD'), { key: '2026', label: '2026', start: '2026-01-01', end: '2026-12-31' });
    assert.equal(taxYearOf('2026-01-01', 'XYZ')?.key, '2026');
    assert.equal(taxYearOf('2026-05-05', undefined)?.key, '2026');
  });

  it('labels the century turn without a stray digit', () => {
    assert.equal(taxYearOf('2099-08-01', 'AUD')?.label, '2099–00');
  });

  it('has no year for something that is not a date', () => {
    assert.equal(taxYearOf('', 'AUD'), undefined);
    assert.equal(taxYearOf('3/11/2025', 'AUD'), undefined);
  });

  it('lists the distinct years, newest first', () => {
    const years = taxYearsOf(['2024-08-01', '2026-12-01', '2025-09-09', '2026-08-30', 'nope'], 'AUD');
    assert.deepEqual(years.map((year) => year.key), ['2026-27', '2025-26', '2024-25']);
  });

  it('includes both ends of a year and nothing outside it', () => {
    const year = taxYearOf('2026-01-10', 'AUD')!;
    assert.equal(inTaxYear('2025-07-01', year), true);
    assert.equal(inTaxYear('2026-06-30', year), true);
    assert.equal(inTaxYear('2025-06-30', year), false);
    assert.equal(inTaxYear('2026-07-01', year), false);
  });
});
