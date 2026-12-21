import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';

import { applyExtraction, listLabels } from './applyExtraction';
import { deviceRecognizer, extractFromImage, recognizerFrom } from './extractFromImage';
import { findDate, findGst, findMerchant, findSerial, findTotal, parseDocumentText } from './parseDocumentText';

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

  it('names the product on the line, and the maker in front of it', () => {
    assert.equal(found.itemName, 'Sony WH-1000XM6 Headphones');
    assert.equal(found.brand, 'Sony');
  });
});

const AMAZON_INVOICE = `amazon.com.au
TAX INVOICE
Paid
Sold by Amazon Commercial Services Pty Ltd
ABN: 30616935623
Document date 25 November 2026
Document # AUK28B9TD4C3I
Total payable 138.00 AUD
Billing address
Pathik PATEL
1/14 Nelson st, RINGWOOD, VIC, 3134
Order information
Order Date 24 November 2026
Order no. 249-7174569-9814206
Order placed by Pathik PATEL
Document details
Description Qty Unit Price (excl. GST) GST rate Unit Price (incl. GST) Item subtotal (incl. GST)
Ninja BlendBoss Personal Smoothie Blender, 26oz Travel Cup, Stone Mint | 1200W motor with stainless steel CrushBlade, leak-proof straw lid and Auto-iQ programs, smoothies and frozen drinks, DB3515DANZ | B0GF5P1MFP 1 125.45 AUD 10% 138.00 AUD 138.00 AUD
Shipping Charges 0.00 AUD
Document total 138.00 AUD
GST rate Item subtotal (excl. GST) GST subtotal
10% 125.45 AUD 12.55 AUD
TOTAL 125.45 AUD 12.55 AUD`;

const AMAZON_ORDER = `Order Summary
Order placed 24 November 2026 Order number 249-7174569-9814206
Dispatch to
Pathik PATEL
1/14 Nelson st, RINGWOOD, VIC 3134
Payment method
Gift Card
Mastercard ending in 4660
Item(s) Subtotal: $125.45
Delivery: $0.00
Total Before GST: $125.45
GST: $12.55
Total: $136.00
Gift Card Amount: -$53.30
Grand Total: $44.70
Delivered 26 November
Your package was left near the front door or porch.
Ninja BlendBoss Personal Smoothie Blender, 26oz Travel Cup, Stone Mint | 1200W motor, DB3515DANZ
Sold by: Amazon AU
$138.00`;

describe('an Amazon tax invoice', () => {
  const found = parseDocumentText(AMAZON_INVOICE, 'receipt', { today: '2026-12-15' });

  it('names the blender, not the shop', () => {
    assert.equal(found.itemName, 'Ninja BlendBoss Personal Smoothie Blender');
    assert.equal(found.brand, 'Ninja');
    assert.equal(found.modelNumber, 'DB3515DANZ');
    assert.equal(found.merchant, 'Amazon');
  });

  it('uses the order date, the amount payable and the GST', () => {
    assert.equal(found.purchaseDate, '2026-11-24');
    assert.equal(found.price, 138);
    assert.equal(found.gst, 12.55);
    assert.equal(found.priceTax, 'included');
  });

  it('reads a model code such as DB351SDANZ from the product line', () => {
    const found = parseDocumentText(
      'Ninja BlendBoss Personal Smoothie Blender DB351SDANZ\nTotal payable 138.00 AUD\nGST included 12.55 AUD',
      'receipt',
      { today: '2026-12-15' }
    );
    assert.equal(found.modelNumber, 'DB351SDANZ');
    assert.equal(found.itemName, 'Ninja BlendBoss Personal Smoothie Blender');
    assert.equal(found.price, 138);
    assert.equal(found.gst, 12.55);
    assert.equal(found.priceTax, 'included');
  });
});

describe('an Amazon order summary', () => {
  const found = parseDocumentText(AMAZON_ORDER, 'receipt', { today: '2026-12-15' });

  it('reads VAT when the amount is under the label, including a rate line between them', () => {
    const found = parseDocumentText('Corner Shop\nAmount due\n£120.00\nVAT\n20%\n£20.00\nNinja Blender', 'receipt', OPTIONS);
    assert.equal(found.price, 120);
    assert.equal(found.gst, 20);
  });

  it('names the blender and the shop, and takes the grand total left after the gift card', () => {
    assert.equal(found.itemName, 'Ninja BlendBoss Personal Smoothie Blender');
    assert.equal(found.merchant, 'Amazon');
    assert.equal(found.purchaseDate, '2026-11-24');
    assert.equal(found.price, 44.7);
    assert.equal(found.gst, 12.55);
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

  it('takes the grand total when a gift card made it smaller than an earlier total', () => {
    assert.equal(findTotal('Total                          $136.00\nGrand Total                    $44.70'), 44.7);
  });

  it('reads a total whose amount is on the next line, and leaves a product line alone', () => {
    assert.equal(findTotal('TOTAL\n$49.91'), 49.91);
    assert.equal(findTotal('Total items\nWidget $12.00'), undefined);
    assert.equal(findTotal('Total items\nWidget €12,00\nTotal\n€30,00'), 30);
  });
});

describe('GST', () => {
  it('takes the tax under the GST label, not the ex-GST subtotal printed above it', () => {
    const text = 'Corner Shop\nTotal $51.94\nGST\n$47.22\n$4.72';
    assert.equal(findTotal(text), 51.94);
    assert.equal(findGst(text, 51.94), 4.72);
    assert.equal(parseDocumentText(text, 'receipt', OPTIONS).gst, 4.72);
  });

  it('does not treat a lone ex-GST subtotal as the tax', () => {
    assert.equal(findGst('Total $51.94\nGST\n$47.22', 51.94), undefined);
  });

  it('still reads a GST amount that sits under a rate line', () => {
    assert.equal(findGst('Amount due\n£120.00\nVAT\n20%\n£20.00', 120), 20);
  });

  it('keeps the printed GST when a gift card made the amount paid smaller', () => {
    assert.equal(findGst('GST: $12.55\nGrand Total: $44.70', 44.7), 12.55);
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

  it('replaces the country default with a real receipt tax', () => {
    const values = {
      ...emptyFormValues(),
      currency: 'AUD',
      purchasePrice: '110',
      gstPaid: '10.00',
      priceTax: 'included' as const,
      taxRate: '10',
      purchaseDate: TODAY,
    };
    const applied = applyExtraction(values, { price: 110, gst: 8 }, { today: TODAY, taxName: 'GST', defaultGst: '10.00', inclusive: true });
    assert.equal(applied.patch.gstPaid, '8');
    assert.equal(applied.patch.taxRate, '7.84');
  });

  it('does not put an ex-tax subtotal into the tax field', () => {
    const values = {
      ...emptyFormValues(),
      currency: 'AUD',
      purchasePrice: '51.94',
      gstPaid: '4.72',
      priceTax: 'included' as const,
      taxRate: '10',
      purchaseDate: TODAY,
    };
    const applied = applyExtraction(
      values,
      { price: 51.94, gst: 47.22 },
      { today: TODAY, taxName: 'GST', defaultGst: '4.72', inclusive: true }
    );
    assert.equal(applied.patch.gstPaid, undefined);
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
