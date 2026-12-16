import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { describe, it } from 'node:test';

import { parseDocumentText } from '@/features/capture/extract/parseDocumentText';

import { jpegFromPdf, textFromPdf } from './pdfText';

const encoder = new TextEncoder();

describe('text from a PDF', () => {
  it('reads plain strings and skips a file that is not a PDF', () => {
    const pdf = encoder.encode('%PDF-1.4\n(JB HI-FI) Tj\n(TOTAL $549.00) Tj\n');
    const text = textFromPdf(pdf);
    assert.match(text, /JB HI-FI/);
    assert.match(text, /TOTAL \$549\.00/);
    assert.equal(textFromPdf(encoder.encode('not a pdf (TOTAL $1.00)')), '');
  });

  it('turns PDF escapes back into characters', () => {
    const pdf = encoder.encode('%PDF-1.4\n(Caf\\351 receipt\\nline) Tj\n');
    assert.match(textFromPdf(pdf), /Café receipt/);
  });

  it('returns nothing when the only strings are too short to be a receipt', () => {
    assert.equal(textFromPdf(encoder.encode('%PDF-1.4\n(A) Tj (B) Tj\n')), '');
  });

  it('reads a FlateDecode stream, the kind an Amazon invoice uses', () => {
    const page = `amazon.com.au
TAX INVOICE
Paid
Sold by Amazon Commercial Services Pty Ltd
ABN: 30616935623
Document date 25 November 2026
Total payable 138.00 AUD
Order Date 24 November 2026
Ninja BlendBoss Personal Smoothie Blender, 26oz Travel Cup, Stone Mint | 1200W motor, DB3515DANZ
Document total 138.00 AUD
GST rate Item subtotal (excl. GST) GST subtotal
10% 125.45 AUD 12.55 AUD`
      .split('\n')
      .map((line) => `(${line}) Tj`)
      .join('\n');
    const compressed = deflateSync(Buffer.from(page));
    const pdf = Buffer.concat([
      Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`),
      compressed,
      Buffer.from('\nendstream\nendobj\n'),
    ]);
    const text = textFromPdf(pdf);
    const found = parseDocumentText(text, 'receipt', { today: '2026-12-15' });
    assert.match(text, /amazon.com.au/);
    assert.equal(found.merchant, 'Amazon');
    assert.equal(found.purchaseDate, '2026-11-24');
    assert.equal(found.price, 138);
  });

  it('does not treat a photo of a page, or a link beside it, as the invoice words', () => {
    const photo = Buffer.from('(TOTAL $999.00) Tj (24 November 2026) Tj amazon 138.00');
    const pdf = Buffer.concat([
      Buffer.from('%PDF-1.4\n(https://www.amazon.com.au/dp/B0GF6PXMFP) \n'),
      Buffer.from(`1 0 obj\n<< /Subtype /Image /Filter /DCTDecode /Length ${photo.length} >>\nstream\n`),
      photo,
      Buffer.from('\nendstream\nendobj\n'),
    ]);
    assert.equal(textFromPdf(pdf), '');
  });

  it('joins letters and digits a page paints one glyph at a time, including the price and the model', () => {
    const page = [
      '(amazon.com.au) Tj',
      '0 -14 Td',
      '(N) Tj (i) Tj (n) Tj (j) Tj (a) Tj ( ) Tj (B) Tj (l) Tj (e) Tj (n) Tj (d) Tj (e) Tj (r) Tj',
      '0 -14 Td',
      '(D) Tj (B) Tj (3) Tj (5) Tj (1) Tj (S) Tj (D) Tj (A) Tj (N) Tj (Z) Tj',
      '0 -14 Td',
      '[(Total payable ) -240 (138.00) ( AUD)] TJ',
      '0 -14 Td',
      '(GST included ) Tj (12.55) Tj',
    ].join('\n');
    const pdf = encoder.encode(`%PDF-1.4\n${page}\n`);
    const text = textFromPdf(pdf);
    const found = parseDocumentText(text, 'receipt', { today: '2026-12-15' });
    assert.match(text, /Ninja Blender/);
    assert.match(text, /DB351SDANZ/);
    assert.match(text, /138\.00/);
    assert.equal(found.merchant, 'Amazon');
    assert.equal(found.itemName, 'Ninja Blender');
    assert.equal(found.modelNumber, 'DB351SDANZ');
    assert.equal(found.price, 138);
    assert.equal(found.gst, 12.55);
    assert.equal(found.priceTax, 'included');
  });

  it('keeps a total beside its label, and a VAT amount under its own label', () => {
    const page = [
      '1 0 0 1 72 700 Tm (Total) Tj',
      '1 0 0 1 400 700 Tm (138.00) Tj',
      '1 0 0 1 72 680 Tm (VAT) Tj',
      '1 0 0 1 400 664 Tm (12.55) Tj',
      '1 0 0 1 72 640 Tm (Ninja Blender) Tj',
    ].join('\n');
    const found = parseDocumentText(textFromPdf(encoder.encode(`%PDF-1.4\n${page}\n`)), 'receipt', { today: '2026-12-15' });
    assert.equal(found.price, 138);
    assert.equal(found.gst, 12.55);
    assert.equal(found.itemName, 'Ninja Blender');
  });

  it('reads a total and GST stacked under their labels', () => {
    const page = ['(TOTAL) Tj', '0 -16 Td', '($49.91) Tj', '0 -16 Td', '(GST) Tj', '0 -16 Td', '(4.54) Tj', '0 -16 Td', '(Sony Headphones) Tj'].join('\n');
    const found = parseDocumentText(textFromPdf(encoder.encode(`%PDF-1.4\n${page}\n`)), 'receipt', { today: '2026-12-15' });
    assert.equal(found.price, 49.91);
    assert.equal(found.gst, 4.54);
  });

  it('pulls the JPEG out of a photo page so the receipt reader can see it', () => {
    const photo = Buffer.from([0xff, 0xd8, 0xff, 0xd9, 0x01, 0x02, 0x03, 0x04]);
    const pdf = Buffer.concat([
      Buffer.from('%PDF-1.4\n'),
      Buffer.from(`1 0 obj\n<< /Subtype /Image /Filter /DCTDecode /Length ${photo.length} >>\nstream\n`),
      photo,
      Buffer.from('\nendstream\nendobj\n'),
    ]);
    assert.equal(jpegFromPdf(pdf)?.length, photo.length);
    assert.equal(jpegFromPdf(pdf)?.[0], 0xff);
  });
});
