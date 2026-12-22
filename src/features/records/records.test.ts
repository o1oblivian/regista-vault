import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PACK_CLASSES,
  assetIdsWithReceipt,
  isPackClass,
  receiptFileStates,
  matchesRecordFilter,
  parseWorkUse,
  recordClassLabel,
  tallyByRecordClass,
  shareHeading,
  shareNoun,
  workUseOf,
} from '@/domain/records/recordClass';
import { emptyFormValues, toAssetInput } from '@/features/assets/form/formValues';
import { parseCsv } from '@/lib/csv';
import type { Asset, VaultDocument } from '@/types/asset';

import { EXPORT_NOTICE, PACK_DISCLAIMER } from './disclaimers';
import { buildPackCsv } from './pack/packCsv';
import { ROWS_FIRST_PAGE, ROWS_NEXT_PAGE, buildPackHtml, chunkRows } from './pack/packHtml';
import { receiptFileKind, receiptRefsFor, sortForPack, summarisePack, warrantyRefsFor, type PackItem } from './pack/packItems';

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 'a1',
    name: 'MacBook Pro 16"',
    brand: 'Apple',
    modelNumber: 'A2780',
    category: 'tech',
    purchasePrice: 3499,
    currency: 'AUD',
    purchaseDate: '2026-02-01',
    warrantyEndDate: '2027-02-01',
    photoUrl: 'file:///p.jpg',
    location: 'Office',
    status: 'verified',
    specs: {},
    ...overrides,
  };
}

function doc(overrides: Partial<VaultDocument> = {}): VaultDocument {
  return { id: 'd1', assetId: 'a1', kind: 'receipt', title: 'Receipt', fileUri: 'file:///r1.jpg', createdAt: 1_770_000_000_000, ...overrides };
}

function item(overrides: Partial<Asset> = {}, receipts: PackItem['receipts'] = []): PackItem {
  return { asset: asset(overrides), receipts };
}

const IMAGE_RECEIPT = {
  title: 'Receipt',
  fileUri: 'file:///r1.jpg',
  filedOn: '2026-02-01',
  kind: 'image' as const,
  dataUri: 'data:image/jpeg;base64,AAAA',
};

describe('record class helpers', () => {
  it('label items with the owner-chosen names, and flag the rest as unclassified', () => {
    assert.equal(recordClassLabel(asset({ recordClass: 'work' })), 'Work / Business');
    assert.equal(recordClassLabel(asset({ recordClass: 'personal' })), 'Personal');
    assert.equal(recordClassLabel(asset({ recordClass: 'collectible' })), 'Collectible / Luxury');
    assert.equal(recordClassLabel(asset()), 'Unclassified');
  });

  it('filter and tally by class', () => {
    const items = [asset({ recordClass: 'work' }), asset({ recordClass: 'work' }), asset({ recordClass: 'personal' }), asset()];
    assert.deepEqual(tallyByRecordClass(items), { all: 4, work: 2, personal: 1, school: 0, collectible: 0, unclassified: 1 });
    assert.equal(items.filter((a) => matchesRecordFilter(a, 'work')).length, 2);
    assert.equal(items.filter((a) => matchesRecordFilter(a, 'unclassified')).length, 1);
    assert.equal(items.filter((a) => matchesRecordFilter(a, 'all')).length, 4);
  });

  it('filter and tally School / Kids the same way as Work', () => {
    const items = [
      asset({ recordClass: 'school' }),
      asset({ recordClass: 'school' }),
      asset({ recordClass: 'school' }),
      asset({ recordClass: 'work' }),
      asset(),
    ];
    assert.deepEqual(tallyByRecordClass(items), { all: 5, work: 1, personal: 0, school: 3, collectible: 0, unclassified: 1 });
    assert.equal(items.filter((a) => matchesRecordFilter(a, 'school')).length, 3);
    assert.equal(recordClassLabel(asset({ recordClass: 'school' })), 'School / Kids');
  });

  it('name the files that carry a claim switch, a share of use and a records pack', () => {
    assert.deepEqual([...PACK_CLASSES], ['work', 'school']);
    assert.ok(isPackClass('work'));
    assert.ok(isPackClass('school'));
    for (const other of ['personal', 'collectible', '', undefined] as const) assert.ok(!isPackClass(other), String(other));
    assert.equal(shareNoun('school'), 'school use');
    assert.equal(shareNoun('work'), 'business use');
    assert.equal(shareNoun(undefined), 'business use');
    assert.equal(shareHeading('school'), 'School use');
    assert.equal(shareHeading('work'), 'Work use');
  });

  it('parse work use as a whole number from 1 to 100 only', () => {
    assert.equal(parseWorkUse('70'), 70);
    assert.equal(parseWorkUse(' 100% '), 100);
    assert.equal(parseWorkUse('1'), 1);
    for (const bad of ['0', '101', '', 'abc', '7.5', '-5']) assert.equal(parseWorkUse(bad), null, bad);
    assert.equal(workUseOf(asset()), 100);
    assert.equal(workUseOf(asset({ workUsePct: 60 })), 60);
  });

  it('find which items have a receipt from documents or the primary receipt', () => {
    const items = [asset({ id: 'a1' }), asset({ id: 'a2', receiptUrl: 'file:///x.jpg' }), asset({ id: 'a3' })];
    const ids = assetIdsWithReceipt(items, [doc({ assetId: 'a1' }), doc({ id: 'd2', assetId: 'a3', kind: 'manual' })]);
    assert.deepEqual([...ids].sort(), ['a1', 'a2']);
  });
});

describe('record class in the form', () => {
  const filled = () => ({
    ...emptyFormValues(),
    category: 'tech' as const,
    photoUri: 'file:///p.jpg',
    name: 'Laptop',
    brand: 'Apple',
    modelNumber: 'A1',
    location: 'Office',
    purchasePrice: '1000',
  });

  it('makes the owner choose a class, and stores 100 for work use when it is not a work or claimable item', () => {
    const blank = toAssetInput(filled());
    assert.ok(!blank.ok);
    assert.equal(blank.errors.recordClass, 'Choose how to file this record.');
    const result = toAssetInput({ ...filled(), recordClass: 'personal' });
    assert.ok(result.ok);
    assert.equal(result.input.recordClass, 'personal');
    assert.equal(result.input.workUsePct, 100);
    assert.equal(result.input.taxClaimable, undefined);
    assert.equal(result.input.taxRegion, undefined);
  });

  it('keeps the claimable mark with its business use, on any file', () => {
    const result = toAssetInput({ ...filled(), recordClass: 'personal', taxClaimable: true, workUsePct: '40' });
    assert.ok(result.ok);
    assert.equal(result.input.taxClaimable, true);
    assert.equal(result.input.workUsePct, 40);
    const bad = toAssetInput({ ...filled(), recordClass: 'personal', taxClaimable: true, workUsePct: '0' });
    assert.ok(!bad.ok);
    assert.ok(bad.errors.workUsePct);
  });

  it('keeps a tax region only when it differs from the one the currency gives', () => {
    const same = toAssetInput({ ...filled(), recordClass: 'work', currency: 'AUD', taxRegion: 'AUD' });
    assert.ok(same.ok);
    assert.equal(same.input.taxRegion, undefined);
    const other = toAssetInput({ ...filled(), recordClass: 'work', currency: 'AUD', taxRegion: 'NZD' });
    assert.ok(other.ok);
    assert.equal(other.input.taxRegion, 'NZD');
    const junk = toAssetInput({ ...filled(), recordClass: 'work', currency: 'AUD', taxRegion: 'XXX' });
    assert.ok(junk.ok);
    assert.equal(junk.input.taxRegion, undefined);
  });

  it('never blocks on tax: every tax field can be left blank', () => {
    const result = toAssetInput({ ...filled(), recordClass: 'personal', gstPaid: '', priceTax: '', taxRegion: '', taxClaimable: false });
    assert.ok(result.ok);
    assert.equal(result.input.gstPaid, undefined);
    assert.equal(result.input.priceTax, undefined);
  });

  it('names the tax of the country in the error for a bad amount', () => {
    const uk = toAssetInput({ ...filled(), recordClass: 'personal', currency: 'GBP', gstPaid: 'abc' });
    assert.ok(!uk.ok);
    assert.equal(uk.errors.gstPaid, 'Enter the VAT amount as printed on the receipt.');
  });

  it('keeps a work class with its work-use percentage', () => {
    const result = toAssetInput({ ...filled(), recordClass: 'work', workUsePct: '70' });
    assert.ok(result.ok);
    assert.equal(result.input.recordClass, 'work');
    assert.equal(result.input.workUsePct, 70);
  });

  it('treats a School / Kids record exactly like a Work one: it keeps its share of use and its claim mark', () => {
    const result = toAssetInput({ ...filled(), recordClass: 'school', workUsePct: '60', taxClaimable: true });
    assert.ok(result.ok);
    assert.equal(result.input.recordClass, 'school');
    assert.equal(result.input.workUsePct, 60);
    assert.equal(result.input.taxClaimable, true);

    const unmarked = toAssetInput({ ...filled(), recordClass: 'school', workUsePct: '75' });
    assert.ok(unmarked.ok);
    assert.equal(unmarked.input.workUsePct, 75, 'the share is kept even when the record is not marked claimable');
    assert.equal(unmarked.input.taxClaimable, undefined);

    const bad = toAssetInput({ ...filled(), recordClass: 'school', workUsePct: '150' });
    assert.ok(!bad.ok);
    assert.equal(bad.errors.workUsePct, 'Enter a whole number from 1 to 100.');
  });

  it('rejects an invalid work-use percentage only for work items', () => {
    const bad = toAssetInput({ ...filled(), recordClass: 'work', workUsePct: '150' });
    assert.ok(!bad.ok);
    assert.ok(bad.errors.workUsePct);
    const personal = toAssetInput({ ...filled(), recordClass: 'personal', workUsePct: '150' });
    assert.ok(personal.ok);
    assert.equal(personal.input.workUsePct, 100);
    assert.equal(personal.input.taxClaimable, undefined);
  });
});

describe('pack items', () => {
  it('detect receipt file kinds', () => {
    assert.equal(receiptFileKind('file:///a.JPG'), 'image');
    assert.equal(receiptFileKind('file:///a.pdf'), 'pdf');
    assert.equal(receiptFileKind('file:///a', 'application/pdf'), 'pdf');
    assert.equal(receiptFileKind('file:///a', 'image/png'), 'image');
    assert.equal(receiptFileKind('file:///a.bin'), 'other');
  });

  it('list receipt documents oldest first and add the primary receipt only when no document covers it', () => {
    const a = asset({ receiptUrl: 'file:///r1.jpg' });
    const refs = receiptRefsFor(a, [
      doc({ id: 'd2', fileUri: 'file:///r2.jpg', createdAt: 2_000 }),
      doc({ id: 'd1', fileUri: 'file:///r1.jpg', createdAt: 1_000 }),
      doc({ id: 'd3', assetId: 'other', fileUri: 'file:///o.jpg' }),
      doc({ id: 'd4', kind: 'manual', fileUri: 'file:///m.pdf' }),
    ]);
    assert.deepEqual(refs.map((r) => r.fileUri), ['file:///r1.jpg', 'file:///r2.jpg']);
    const orphan = receiptRefsFor(asset({ receiptUrl: 'file:///solo.jpg' }), []);
    assert.equal(orphan.length, 1);
  });

  it('lists warranty cards oldest first and leaves receipts out of that list', () => {
    const refs = warrantyRefsFor(asset(), [
      doc({ id: 'w2', kind: 'warranty', title: 'Card', fileUri: 'file:///w2.jpg', createdAt: 2_000 }),
      doc({ id: 'w1', kind: 'warranty', title: 'Card', fileUri: 'file:///w1.jpg', createdAt: 1_000 }),
      doc({ id: 'd1', fileUri: 'file:///r1.jpg' }),
    ]);
    assert.deepEqual(refs.map((ref) => ref.fileUri), ['file:///w1.jpg', 'file:///w2.jpg']);
  });

  it('sort by purchase date and summarise without calculating anything beyond counts and a price total', () => {
    const items = sortForPack([item({ id: 'b', purchaseDate: '2026-05-01' }), item({ id: 'a', purchaseDate: '2026-01-01' })]);
    assert.deepEqual(items.map((i) => i.asset.id), ['a', 'b']);
    const summary = summarisePack([
      item({ purchasePrice: 100.1 }, [IMAGE_RECEIPT]),
      item({ id: 'a2', purchasePrice: 200.2 }, [{ ...IMAGE_RECEIPT, kind: 'pdf', dataUri: null }]),
      item({ id: 'a3', purchasePrice: 0.5 }),
    ]);
    assert.deepEqual(summary, { itemCount: 3, withReceipt: 2, withoutReceipt: 1, embeddedReceipts: 1, notEmbedded: 1, missingFiles: 0, total: 300.8 });
  });

  it('tells a receipt that is on the device from one that is only recorded', () => {
    const items = [asset({ id: 'a1' }), asset({ id: 'a2' }), asset({ id: 'a3', receiptUrl: 'file:///gone.jpg' })];
    const states = receiptFileStates(
      items,
      [doc({ assetId: 'a1', fileUri: 'file:///here.jpg' }), doc({ id: 'd2', assetId: 'a3', fileUri: 'file:///gone.jpg' })],
      (uri) => uri === 'file:///here.jpg'
    );
    assert.equal(states.get('a1'), 'present');
    assert.equal(states.get('a2'), 'none');
    assert.equal(states.get('a3'), 'missing');
  });

  it('does not count a receipt whose file is gone as one on file', () => {
    const gone = { ...IMAGE_RECEIPT, dataUri: null, missing: true };
    const summary = summarisePack([item({}, [gone]), item({ id: 'b' }, [IMAGE_RECEIPT, gone])]);
    assert.equal(summary.withReceipt, 1);
    assert.equal(summary.missingFiles, 2);
    assert.equal(summary.embeddedReceipts, 1);
    assert.equal(summary.notEmbedded, 0);
    const html = buildPackHtml({ items: [item({}, [gone])], generatedAt: new Date('2026-10-24T09:00:00Z') });
    assert.match(html, /File missing/);
    assert.doesNotMatch(html, /1 on file/);
  });
});

describe('PDF pack', () => {
  const generatedAt = new Date('2026-10-24T09:00:00Z');

  it('prints the mandatory disclaimer in the footer of every page', () => {
    const items = Array.from({ length: 30 }, (_, i) => item({ id: `a${i}`, name: `Item ${i}` }, [IMAGE_RECEIPT]));
    const html = buildPackHtml({ items, generatedAt });
    const pages = html.split('<div class="page">').length - 1;
    const footers = html.split(PACK_DISCLAIMER).length - 1;
    // 30 rows: 5 on the first page, then 8, 8, 8 and 1 -> 5 schedule pages, 2 value summary pages, 30 receipt pages.
    assert.equal(pages, 37);
    assert.equal(footers, pages);
    assert.match(html, /Page 37 of 37/);
    assert.match(html, /A4 landscape/);
    assert.match(html, /font-size: 14px/);
    assert.match(html, /user-scalable=yes/);
  });

  it('carries the exact disclaimer wording', () => {
    assert.equal(
      PACK_DISCLAIMER,
      'DISCLAIMER: This document is an unverified collation of user-entered records and uploaded receipts compiled for convenience. Regista does not assess tax deductibility or legal depreciation. Consult a registered tax agent or financial professional before lodging claims.'
    );
    assert.equal(
      EXPORT_NOTICE,
      'Regista is an asset and receipt record-keeping tool. It does not provide tax, legal, or accounting advice. Confirm all expense classifications and deduction eligibility with your qualified accountant or licensed financial adviser.'
    );
  });

  it('puts the schedule first and one receipt per page, skipping files that cannot be embedded', () => {
    const html = buildPackHtml({
      items: [
        item({ name: 'Laptop', recordClass: 'work', workUsePct: 70 }, [IMAGE_RECEIPT, { ...IMAGE_RECEIPT, kind: 'pdf', dataUri: null }]),
        item({ id: 'a2', name: 'Watch', recordClass: 'collectible' }),
      ],
      generatedAt,
      preparedFor: 'Pat <Accountant>',
    });
    // One schedule page, two value summary pages, then the single embeddable receipt.
    assert.equal(html.split('<div class="page">').length - 1, 4);
    assert.match(html, /Value summary/);
    assert.match(html, /Work use 70%/);
    assert.match(html, /Collectible \/ Luxury/);
    assert.match(html, /Not on file/);
    assert.match(html, /1 not embedded/);
    assert.match(html, /Prepared for Pat &lt;Accountant&gt;/);
    assert.equal(html.split('data:image/jpeg;base64,AAAA').length - 1, 1);
  });

  it('adds one full page for each warranty card image after the receipts', () => {
    const html = buildPackHtml({
      items: [{ ...item({ name: 'Laptop' }, [IMAGE_RECEIPT]), warranties: [{ ...IMAGE_RECEIPT, title: 'Warranty card' }] }],
      generatedAt,
    });
    assert.equal(html.split('<div class="page">').length - 1, 5);
    assert.match(html, /Warranty 1 of 1/);
    assert.match(html, /Warranty card/);
    assert.equal(html.split('data:image/jpeg;base64,AAAA').length - 1, 2);
  });

  it('shows the School / Kids file and its use share on the schedule, with the receipt embedded', () => {
    const html = buildPackHtml({
      items: [item({ name: 'School laptop', recordClass: 'school', workUsePct: 80 }, [IMAGE_RECEIPT])],
      generatedAt,
    });
    assert.match(html, /School \/ Kids/);
    assert.match(html, /School use 80%/);
    assert.doesNotMatch(html, /Work use/);
    assert.match(html, /Owner-chosen record classes: School \/ Kids 1/);
    assert.equal(html.split('data:image/jpeg;base64,AAAA').length - 1, 1);
  });

  it('never presents a deduction or claim amount', () => {
    for (const recordClass of ['work', 'school'] as const) {
      const html = buildPackHtml({ items: [item({ recordClass, workUsePct: 70 })], generatedAt });
      assert.doesNotMatch(html.replaceAll(PACK_DISCLAIMER, ''), /claimable|deductible|GST|depreciation/i, recordClass);
    }
  });

  it('chunks rows with a shorter first page', () => {
    assert.deepEqual(chunkRows([]), [[]]);
    const rows = Array.from({ length: ROWS_FIRST_PAGE + ROWS_NEXT_PAGE + 1 }, (_, i) => i);
    assert.deepEqual(chunkRows(rows).map((page) => page.length), [ROWS_FIRST_PAGE, ROWS_NEXT_PAGE, 1]);
  });
});

describe('CSV pack', () => {
  it('lists the items and ends with the disclaimer', () => {
    const csv = buildPackCsv([
      item({ name: 'Laptop, 16"', recordClass: 'work', workUsePct: 70, serialNumber: 'SN1' }, [IMAGE_RECEIPT]),
      item({ id: 'a2', name: 'Fridge', recordClass: 'personal' }),
    ]);
    const rows = parseCsv(csv);
    assert.equal(rows[0]?.[0], 'Item');
    assert.equal(rows[1]?.[0], 'Laptop, 16"');
    assert.equal(rows[1]?.[5], 'Work / Business');
    assert.equal(rows[1]?.[6], '70');
    assert.equal(rows[2]?.[6], '');
    assert.equal(rows[1]?.[11], '1');
    assert.equal(rows[0]?.[14], 'Replacement cost');
    assert.match(rows[1]?.[15] ?? '', /^(Owner-stated|Purchase price used|Estimate)$/);
    assert.equal(rows[rows.length - 1]?.[0], PACK_DISCLAIMER);
  });

  it('lists School / Kids items with their share of use and their receipts, like Work items', () => {
    const rows = parseCsv(
      buildPackCsv([
        item({ name: 'School laptop', recordClass: 'school', workUsePct: 80 }, [IMAGE_RECEIPT]),
        item({ id: 'a2', name: 'Uniform', recordClass: 'school' }),
        item({ id: 'a3', name: 'Sofa', recordClass: 'personal' }),
      ])
    );
    assert.equal(rows[0]?.[6], 'Work / school use % (owner-recorded)');
    assert.equal(rows[1]?.[5], 'School / Kids');
    assert.equal(rows[1]?.[6], '80');
    assert.equal(rows[1]?.[11], '1');
    assert.equal(rows[2]?.[6], '100', 'an unset share reads as the default 100');
    assert.equal(rows[3]?.[6], '', 'a personal item has no share of use');
    assert.equal(rows[rows.length - 1]?.[0], PACK_DISCLAIMER);
  });

  it('does not count a receipt whose file is gone, and says so', () => {
    const gone = { ...IMAGE_RECEIPT, title: 'Old receipt', dataUri: null, missing: true };
    const rows = parseCsv(buildPackCsv([item({}, [IMAGE_RECEIPT, gone])]));
    assert.equal(rows[1]?.[11], '1');
    assert.equal(rows[1]?.[12], 'Receipt; Old receipt (file missing from the device)');
  });
});
