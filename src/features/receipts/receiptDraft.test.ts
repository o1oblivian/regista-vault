import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { categoryStandInImage } from '@/features/add/photoChoice';
import { buildInitialValues } from '@/features/assets/form/newItemValues';
import { parseDocumentText } from '@/features/capture/extract/parseDocumentText';
import { MODEL_IMAGES } from '@/features/catalog/models/modelImages';

import { factsFromExtraction, hasReceiptFacts, itemDraftFromFacts, mergeReceiptFacts, nameFromReceipt, receiptFactRows, receiptReadNote, receiptTextIsEnough, suggestedItemName } from './receiptDraft';

const AMAZON_INVOICE = `amazon.com.au
TAX INVOICE
Document date 25 November 2026
Total payable 138.00 AUD
Order Date 24 November 2026
Order placed by Pathik PATEL
Description Qty Unit Price (excl. GST) GST rate
Ninja BlendBoss Personal Smoothie Blender, 26oz Travel Cup, Stone Mint | DB3515DANZ | B0GF5P1MFP
Document total 138.00 AUD
GST rate Item subtotal (excl. GST) GST subtotal
10% 125.45 AUD 12.55 AUD`;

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

describe('a receipt turned into an item draft', () => {
  const facts = factsFromExtraction(parseDocumentText(RECEIPT, 'receipt', { today: '2026-12-15' }));

  it('keeps the store, the date, the total and the tax for the form', () => {
    assert.equal(facts.store, 'Jb Hi-Fi');
    assert.equal(facts.purchaseDate, '2026-03-12');
    assert.equal(facts.price, '549');
    assert.equal(facts.gst, '49.91');
    assert.equal(facts.priceTax, 'included');
    assert.equal('serialNumber' in facts, false, 'only a rating plate gives a serial number');
    assert.equal(facts.itemName, 'Sony WH-1000XM6 Headphones');
    assert.equal(suggestedItemName(facts), 'Sony WH-1000XM6 Headphones');
  });

  it('shows only the lines that were read', () => {
    const labels = receiptFactRows(facts).map((row) => row.label);
    assert.deepEqual(labels, ['Store', 'Date', 'Total', 'Tax', 'Model']);
    assert.equal(receiptFactRows(facts).find((row) => row.label === 'Date')?.value, '12 Mar 2026');
    assert.equal(receiptFactRows(facts).find((row) => row.label === 'Total')?.value, '$549');
    assert.equal(receiptFactRows(facts).find((row) => row.label === 'Tax')?.value, '$49.91 · included');
    assert.equal(receiptFactRows(facts).find((row) => row.label === 'Model')?.value, 'WH1000XM6/B');
  });

  it('offers no name and no lines when the read found nothing', () => {
    const empty = factsFromExtraction({});
    assert.equal(hasReceiptFacts(empty), false);
    assert.equal(suggestedItemName(empty), undefined);
    assert.deepEqual(receiptFactRows(empty), []);
  });

  it('fills the blender from an Amazon invoice, and does not file the shop as a laptop', () => {
    const facts = factsFromExtraction(parseDocumentText(AMAZON_INVOICE, 'receipt', { today: '2026-12-15' }));
    assert.equal(nameFromReceipt('', facts), 'Ninja BlendBoss Personal Smoothie Blender');
    assert.equal(nameFromReceipt('amazon', facts), 'Ninja BlendBoss Personal Smoothie Blender');
    assert.equal(nameFromReceipt('Kitchen blender', facts), 'Kitchen blender');
    const draft = itemDraftFromFacts(facts);
    assert.equal(draft.name, 'Ninja BlendBoss Personal Smoothie Blender');
    assert.equal(draft.store, 'Amazon');
    assert.equal(draft.category, 'appliances');
    assert.equal(draft.type, 'blender');
    assert.equal(draft.price, '138');
    assert.equal(draft.gst, '12.55');
    assert.equal(draft.purchaseDate, '2026-11-24');
    assert.equal(draft.warrantyMonths, '12');
    const values = buildInitialValues(draft);
    assert.equal(values.name, 'Ninja BlendBoss Personal Smoothie Blender');
    assert.equal(values.store, 'Amazon');
    assert.equal(values.category, 'appliances');
    assert.equal(values.itemType, 'blender');
    assert.equal(values.purchasePrice, '138');
    assert.equal(values.gstPaid, '12.55');
    assert.equal(values.priceTax, 'included');
    assert.equal(values.brand, 'Ninja');
    assert.equal(values.modelNumber, 'DB3515DANZ');
    assert.equal(categoryStandInImage(values.name, values.category), MODEL_IMAGES.standMixer);
  });

  it('keeps a price read from the page and fills a model that only the picture had', () => {
    const merged = mergeReceiptFacts(
      { store: 'Amazon', price: '138', purchaseDate: '2026-11-24' },
      { store: 'Other', modelNumber: 'DB351SDANZ', gst: '12.55', priceTax: 'included' }
    );
    assert.equal(merged.store, 'Amazon');
    assert.equal(merged.price, '138');
    assert.equal(merged.modelNumber, 'DB351SDANZ');
    assert.equal(merged.gst, '12.55');
    assert.equal(merged.priceTax, 'included');
  });

  it('asks for the picture when the page text dropped the price, the product or the tax', () => {
    const today = { store: 'Amazon', purchaseDate: '2026-11-24' };
    assert.equal(receiptTextIsEnough(today, 'GST subtotal 12.55'), false);
    assert.equal(receiptTextIsEnough({ ...today, price: '138', itemName: 'Ninja Blender' }, 'GST subtotal 12.55'), false);
    assert.equal(
      receiptTextIsEnough({ ...today, price: '138', itemName: 'Ninja Blender', gst: '12.55', priceTax: 'included' }, 'GST subtotal 12.55'),
      true
    );
  });

  it('says the file is kept when nothing could be read', () => {
    assert.match(receiptReadNote('image', 'found'), /change any of it/i);
    assert.match(receiptReadNote('image', 'none'), /photo stays attached/i);
    assert.match(receiptReadNote('pdf', 'none'), /PDF could not be read/);
    assert.match(receiptReadNote('image', 'unavailable'), /cannot read a photo/);
  });
});
