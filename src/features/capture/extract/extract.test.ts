import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';

import { applyExtraction, listLabels } from './applyExtraction';
import { deviceRecognizer, extractFromImage, recognizerFrom } from './extractFromImage';
import { findDate, findMerchant, findSerial, findTotal, parseDocumentText } from './parseDocumentText';

const TODAY = '2026-12-08';
const OPTIONS = { today: TODAY };

const RECEIPT = `JB HI-FI PTY LTD
ABN 37 093 322 553
Tax Invoice
Store 5 Chermside QLD
12/03/2026 14:22
Sony WH-1000XM6 Headphones     $549.00
SUBTOTAL                       $549.00
GST included in total           $49.91
TOTAL                          $549.00
EFTPOS                         $549.00
CHANGE                           $0.00
Model: WH1000XM6/B
Serial No: 4127893-A`;

describe('parseDocumentText for a receipt', () => {
  const found = parseDocumentText(RECEIPT, 'receipt', OPTIONS);

  it('reads the seller from the top, without the company suffix', () => {
    assert.equal(found.merchant, 'Jb Hi-Fi');
  });

  it('reads the day-first date', () => {
    assert.equal(found.purchaseDate, '2026-03-12');
  });

  it('takes the price from the total line, not a subtotal, tax or change line', () => {
    assert.equal(found.price, 549);
    assert.equal(found.gst, 49.91);
  });

  it('reads a labelled model and serial', () => {
    assert.equal(found.modelNumber, 'WH1000XM6/B');
    assert.equal(found.serialNumber, '4127893-A');
  });
});

describe('dates', () => {
  it('reads written months and two-digit years', () => {
    assert.equal(findDate('Date: 3 Mar 2026', OPTIONS), '2026-03-03');
    assert.equal(findDate('Mar 3, 2026', OPTIONS), '2026-03-03');
    assert.equal(findDate('03-03-26', OPTIONS), '2026-03-03');
    assert.equal(findDate('2026-03-03', OPTIONS), '2026-03-03');
  });

  it('never accepts a date in the future or an impossible one', () => {
    assert.equal(findDate('01/01/2030', OPTIONS), undefined);
    assert.equal(findDate('31/02/2026', OPTIONS), undefined);
  });

  it('falls back to month-first only when day-first is impossible', () => {
    assert.equal(findDate('12/25/2026', OPTIONS), undefined, 'that is 25 December, which is after today');
    assert.equal(findDate('02/13/2026', OPTIONS), '2026-02-13');
  });
});

describe('totals', () => {
  it('accepts "Total inc GST" as the total', () => {
    assert.equal(findTotal('Total inc GST $1,299.00'), 1299);
  });

  it('does not guess a price when no line is marked as a total', () => {
    assert.equal(findTotal('Widget $12.00\nGadget $30.00'), undefined);
  });

  it('ignores a GST-only line', () => {
    assert.equal(findTotal('GST total $12.00'), undefined);
  });
});

describe('merchant', () => {
  it('skips headings, phone numbers and addresses', () => {
    assert.equal(findMerchant('TAX INVOICE\nPh: 07 3333 4444\n12 Smith St\nBunnings Warehouse'), 'Bunnings Warehouse');
  });

  it('returns nothing when there is no usable line', () => {
    assert.equal(findMerchant('12345\n$12.00'), undefined);
  });
});

describe('serial labels', () => {
  it('reads serial and model from a product label', () => {
    const found = parseDocumentText('Brand: Makita\nModel DHP486Z\nS/N: 98A7Z31B\nMade in Japan', 'label', OPTIONS);
    assert.equal(found.brand, 'Makita');
    assert.equal(found.modelNumber, 'DHP486Z');
    assert.equal(found.serialNumber, '98A7Z31B');
    assert.equal(found.merchant, undefined);
  });

  it('reads an IMEI', () => {
    assert.equal(findSerial('IMEI 356938035643809'), '356938035643809');
  });

  it('does not read the words of the label itself as a serial', () => {
    assert.equal(findSerial('Serial Number'), undefined);
    assert.equal(findSerial('SN-LABEL'), undefined);
  });
});

describe('applyExtraction', () => {
  const found = { merchant: 'Jb Hi-Fi', price: 549, purchaseDate: '2026-03-12', serialNumber: 'ABC123', gst: 49.91 };

  it('fills blank fields and keeps the warranty end in step with the new date', () => {
    const values = { ...emptyFormValues(), purchaseDate: TODAY, warrantyEndDate: '2027-12-08' };
    const applied = applyExtraction(values, found, { today: TODAY });
    assert.equal(applied.patch.store, 'Jb Hi-Fi');
    assert.equal(applied.patch.purchasePrice, '549');
    assert.equal(applied.patch.purchaseDate, '2026-03-12');
    assert.equal(applied.patch.warrantyEndDate, '2027-03-12');
    assert.equal(applied.patch.serialNumber, 'ABC123');
    assert.equal(applied.patch.gstPaid, '49.91');
    assert.deepEqual(applied.filled, ['store', 'price', 'tax', 'purchase date', 'serial number']);
  });

  it('never replaces what the owner already typed', () => {
    const values = { ...emptyFormValues(), store: 'Corner shop', purchasePrice: '500', purchaseDate: '2026-01-02', serialNumber: 'MINE', gstPaid: '45' };
    const applied = applyExtraction(values, found, { today: TODAY });
    assert.deepEqual(applied.patch, {});
    assert.deepEqual(applied.filled, []);
  });

  it('records the receipt tax on any plan, names it for the country, and can undo everything it filled', () => {
    const values = { ...emptyFormValues(), purchaseDate: TODAY };
    const applied = applyExtraction(values, found, { today: TODAY, taxName: 'GST' });
    assert.equal(applied.patch.gstPaid, '49.91');
    assert.ok(applied.filled.includes('GST'));
    assert.equal(applied.undo.store, '');
    assert.equal(applied.undo.purchaseDate, TODAY);
    assert.equal(applied.undo.gstPaid, '');
  });

  it('never replaces a tax amount the owner already typed', () => {
    const values = { ...emptyFormValues(), purchaseDate: TODAY, gstPaid: '12' };
    const applied = applyExtraction(values, found, { today: TODAY, taxName: 'VAT' });
    assert.equal(applied.patch.gstPaid, undefined);
    assert.equal(applied.filled.includes('VAT'), false);
  });
});

describe('listLabels', () => {
  it('joins a list in words', () => {
    assert.equal(listLabels(['store']), 'store');
    assert.equal(listLabels(['store', 'price', 'date']), 'store, price and date');
  });
});

describe('recognizerFrom', () => {
  const mlKit = {
    default: {
      recognize: async (uri: string) => ({ text: `read ${uri}`, blocks: [] }),
    },
  } as unknown as Parameters<typeof recognizerFrom>[0];

  it('has no reader in Expo Go, where the package loads but its native half is missing', () => {
    assert.equal(recognizerFrom(mlKit, false), null);
  });

  it('has no reader when the package itself did not load', () => {
    assert.equal(recognizerFrom(null, true), null);
  });

  it('reads through the package once the native half is there', async () => {
    const recognize = recognizerFrom(mlKit, true);
    assert.equal(typeof recognize, 'function');
    assert.equal(await recognize?.('file:///label.jpg'), 'read file:///label.jpg');
  });

  it('is unavailable under plain Node, as in the web preview', () => {
    assert.equal(deviceRecognizer(), null);
  });
});

describe('extractFromImage', () => {
  it('returns the fields it found', async () => {
    const outcome = await extractFromImage('file:///r.jpg', 'receipt', async () => RECEIPT, TODAY);
    assert.equal(outcome.status, 'found');
  });

  it('reports "none" for text with nothing readable in it', async () => {
    const outcome = await extractFromImage('file:///r.jpg', 'receipt', async () => '~~ ~~', TODAY);
    assert.equal(outcome.status, 'none');
  });

  it('says unavailable when the build has no reader', async () => {
    assert.deepEqual(await extractFromImage('file:///r.jpg', 'receipt', null, TODAY), { status: 'unavailable' });
  });

  it('turns a throwing reader into a quiet failure', async () => {
    const outcome = await extractFromImage('file:///r.jpg', 'receipt', async () => {
      throw new Error('boom');
    }, TODAY);
    assert.deepEqual(outcome, { status: 'failed' });
  });

  it('gives up on a reader that never answers', async () => {
    const outcome = await extractFromImage('file:///r.jpg', 'receipt', () => new Promise<string>(() => undefined), TODAY, 30);
    assert.deepEqual(outcome, { status: 'failed' });
  });
});
