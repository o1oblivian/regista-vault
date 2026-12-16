import assert from 'node:assert/strict';
import test from 'node:test';

import { parseCsv } from '@/lib/csv';
import type { Asset } from '@/types/asset';

import {
  DEPRECIATION_LABEL,
  ELIGIBLE_LABEL,
  NOT_ASSESSED_LABEL,
  SCHEDULE_HEADER,
  buildAccountantScheduleCsv,
  ddmmyyyy,
  financialYear,
  scheduleFigures,
} from './accountantSchedule';

const asset = (overrides: Partial<Asset>): Asset => ({
  id: 'a1',
  name: 'Sony A7R V',
  brand: 'Sony',
  modelNumber: 'ILCE-7RM5',
  category: 'cameras',
  purchasePrice: 1100,
  currency: 'AUD',
  purchaseDate: '2026-03-14',
  warrantyEndDate: '2028-03-14',
  photoUrl: '',
  location: 'Studio',
  status: 'unverified',
  specs: {},
  recordClass: 'work',
  ...overrides,
});

test('figures: GST is one eleventh, credit and basis follow the work-use share', () => {
  const figures = scheduleFigures({ purchasePrice: 1100, workUsePct: 50 });
  assert.equal(figures.gstCents, 10000);
  assert.equal(figures.gstCreditCents, 5000);
  assert.equal(figures.basisCents, 50000);
  assert.equal(figures.classification, ELIGIBLE_LABEL);
});

test('figures: a GST amount entered on the item is used instead of one eleventh', () => {
  const figures = scheduleFigures({ purchasePrice: 1100, workUsePct: 100, gstPaid: 40 });
  assert.equal(figures.gstCents, 4000);
  assert.equal(figures.gstCreditCents, 4000);
  assert.equal(figures.basisCents, 106000);
});

test('figures: tax on top stays out of the cost, and a price with no tax records none', () => {
  const extra = scheduleFigures({ purchasePrice: 1000, gstPaid: 100, priceTax: 'extra', workUsePct: 100 });
  assert.equal(extra.exGstCents, 100000);
  assert.equal(extra.gstCents, 10000);
  assert.equal(extra.basisCents, 100000);
  const hidden = scheduleFigures({ purchasePrice: 1000, priceTax: 'hidden' });
  assert.equal(hidden.gstCents, 0);
  assert.equal(hidden.exGstCents, 100000);
});

test('figures: work use defaults to 100 and a large purchase is a capital asset', () => {
  const figures = scheduleFigures({ purchasePrice: 62500 });
  assert.equal(figures.usePct, 100);
  assert.equal(figures.classification, DEPRECIATION_LABEL);
  assert.equal(figures.gstCreditCents + Math.round(figures.basisCents), figures.grossCents);
});

test('dates are written DD/MM/YYYY', () => {
  assert.equal(ddmmyyyy('2026-03-04'), '04/03/2026');
});

test('financial year runs 1 July to 30 June', () => {
  assert.equal(financialYear('2026-06-30'), '2025-26');
  assert.equal(financialYear('2026-07-01'), '2026-27');
  assert.equal(financialYear('2099-12-31'), '2099-00');
  assert.equal(financialYear('not a date'), 'not a date');
});

test('trade columns: net cost, service dates, and blanks left for the accountant', () => {
  const csv = buildAccountantScheduleCsv([
    {
      asset: asset({ purchasePrice: 1100, nextServiceDate: '2027-03-01', purchaseDate: '2026-08-02' }),
      receipts: [],
      lastServiceDate: '2026-09-15',
    },
  ]);
  const row = parseCsv(csv)[1] ?? [];
  assert.equal(row[12], '2026-27');
  assert.equal(row[13], '1000.00');
  assert.equal(row[14], '15/09/2026');
  assert.equal(row[15], '01/03/2027');
  assert.equal(row[16], '');
  assert.equal(row[17], '');
});

test('the CSV has the exact columns, a row per item and the summary block', () => {
  const csv = buildAccountantScheduleCsv([
    {
      asset: asset({ purchasePrice: 1100, workUsePct: 50, serialNumber: 'SN1', store: 'Digidirect' }),
      receipts: [{ fileName: 'm_1.png', sha256: 'ABC' }],
    },
    { asset: asset({ id: 'a2', name: 'Hilti hammer', purchasePrice: 2200, purchaseDate: '2026-01-02' }), receipts: [] },
  ]);
  const rows = parseCsv(csv);
  assert.deepEqual(rows[0], [...SCHEDULE_HEADER]);
  assert.equal(rows[0]?.length, 22);
  assert.equal(rows[0]?.length, SCHEDULE_HEADER.length);
  assert.equal(rows[1]?.[0], '02/01/2026');
  assert.equal(rows[1]?.[11], 'No receipt on file');
  assert.equal(rows[2]?.[5], '1100.00');
  assert.equal(rows[2]?.[6], '100.00');
  assert.equal(rows[2]?.[7], '50');
  assert.equal(rows[2]?.[8], '50.00');
  assert.equal(rows[2]?.[9], '500.00');
  assert.match(rows[2]?.[11] ?? '', /m_1\.png \(SHA-256 ABC\)/);
  const flat = rows.map((row) => row.join('|'));
  assert.ok(flat.includes('Total Spend (AUD, gross)|3300.00'));
  assert.ok(flat.includes('Total Claimable GST|250.00'));
  assert.ok(flat.includes('Total Deductible Base|2500.00'));
  assert.ok(flat.includes('Count of Receipts on file|1'));
  assert.ok(flat.some((line) => line.startsWith('IMPORTANT:')));
});

test('a receipt whose file is gone is listed as missing and is not counted as on file', () => {
  const csv = buildAccountantScheduleCsv([
    { asset: asset({ id: 'a1', purchaseDate: '2026-01-02' }), receipts: [{ fileName: 'gone.png', sha256: null }] },
    {
      asset: asset({ id: 'a2', name: 'Hilti hammer' }),
      receipts: [
        { fileName: 'here.png', sha256: 'ABC' },
        { fileName: 'gone2.png', sha256: null },
      ],
    },
  ]);
  const rows = parseCsv(csv);
  assert.match(rows[1]?.[11] ?? '', /gone\.png \(file missing from the device, not included\)/);
  assert.doesNotMatch(rows[1]?.[11] ?? '', /SHA-256/);
  assert.match(rows[2]?.[11] ?? '', /here\.png \(SHA-256 ABC\); gone2\.png \(file missing/);
  const flat = rows.map((row) => row.join('|'));
  assert.ok(flat.includes('Count of Receipts on file|1'));
  assert.ok(flat.includes('Items with a receipt|1 of 2'));
});

test('a School / Kids item gets the same figures and receipts as a Work item, without the write-off label', () => {
  const school = scheduleFigures({ purchasePrice: 1100, workUsePct: 50, recordClass: 'school' });
  const work = scheduleFigures({ purchasePrice: 1100, workUsePct: 50, recordClass: 'work' });
  assert.deepEqual({ ...school, classification: '' }, { ...work, classification: '' });
  assert.equal(work.classification, ELIGIBLE_LABEL);
  assert.equal(school.classification, NOT_ASSESSED_LABEL);
  // A large school purchase is not run through the business threshold either.
  assert.equal(scheduleFigures({ purchasePrice: 62500, recordClass: 'school' }).classification, NOT_ASSESSED_LABEL);
});

test('the accountant schedule lists School / Kids items with their receipts, share of use and totals', () => {
  const csv = buildAccountantScheduleCsv([
    {
      asset: asset({ id: 's1', name: 'School laptop', recordClass: 'school', purchasePrice: 1100, workUsePct: 80, serialNumber: 'SL1' }),
      receipts: [{ fileName: 'laptop.png', sha256: 'DEF' }],
      lastServiceDate: '2026-09-15',
    },
    { asset: asset({ id: 's2', name: 'Uniform', recordClass: 'school', purchasePrice: 220, purchaseDate: '2026-01-02' }), receipts: [] },
  ]);
  const rows = parseCsv(csv);
  assert.deepEqual(rows[0], [...SCHEDULE_HEADER]);
  assert.equal(rows[1]?.[1], 'Uniform - ILCE-7RM5');
  assert.equal(rows[1]?.[10], NOT_ASSESSED_LABEL);
  assert.equal(rows[1]?.[11], 'No receipt on file');
  assert.equal(rows[2]?.[1], 'School laptop - ILCE-7RM5');
  assert.equal(rows[2]?.[7], '80');
  assert.equal(rows[2]?.[8], '80.00');
  assert.equal(rows[2]?.[9], '800.00');
  assert.equal(rows[2]?.[10], NOT_ASSESSED_LABEL);
  assert.match(rows[2]?.[11] ?? '', /laptop\.png \(SHA-256 DEF\)/);
  assert.equal(rows[2]?.[14], '15/09/2026');
  const flat = rows.map((row) => row.join('|'));
  assert.ok(flat.includes('Total Spend (AUD, gross)|1320.00'));
  assert.ok(flat.includes('Count of Receipts on file|1'));
  assert.ok(flat.includes('Items with a receipt|1 of 2'));
  assert.ok(flat.some((line) => line.startsWith('IMPORTANT:')));
  assert.ok(!flat.some((line) => line.includes(ELIGIBLE_LABEL) || line.includes(DEPRECIATION_LABEL)), 'no business write-off label');
});
