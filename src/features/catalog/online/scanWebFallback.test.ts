import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { productPageUrl, searchHint, webCaptureForScan, type ScanWebInput } from './scanWebFallback';

const PAGE = 'https://shop.example.com/products/omni-9';
const CODE = '0194252098431';
const REGISTER = 'https://www.registeryourninja.com/reg?m=DB351';
const QR = 'Model: DB351SDANZ\nS/N: R13X3099F3A4\nBrand: Ninja';

function scan(overrides: ScanWebInput = {}): ScanWebInput {
  return { name: 'Saucony Omni 9', brand: 'Saucony', modelNumber: 'S101835-1003', ...overrides };
}

describe('productPageUrl', () => {
  it('keeps a product page and drops a registration form', () => {
    assert.equal(productPageUrl(PAGE), PAGE);
    assert.equal(productPageUrl(REGISTER), undefined);
    assert.equal(productPageUrl('S101835-1003'), undefined);
  });
});

describe('webCaptureForScan', () => {
  it('opens a barcode search when a 1D code has no photo or was not found', () => {
    assert.deepEqual(webCaptureForScan(scan({ photo: undefined, lookup: { code: CODE, status: 'found' } }), CODE, 'linear'), {
      address: CODE,
      query: 'Saucony Omni 9',
    });
    assert.deepEqual(
      webCaptureForScan(scan({ photo: 'https://images.example.com/omni.jpg', lookup: { code: CODE, status: 'not-found' } }), CODE, 'linear'),
      { address: CODE, query: 'Saucony Omni 9' }
    );
    assert.deepEqual(webCaptureForScan({}, CODE, 'linear'), { address: CODE, query: CODE });
    assert.deepEqual(webCaptureForScan({}, '0 194252 098431', 'linear'), { address: CODE, query: CODE });
    assert.equal(searchHint(scan({ photo: undefined }), CODE), 'Saucony Omni 9');
  });

  it('stays on the form when a 1D lookup already has a name and a photo', () => {
    assert.equal(
      webCaptureForScan(scan({ photo: 'https://images.example.com/omni.jpg', lookup: { code: CODE, status: 'found' } }), CODE, 'linear'),
      null
    );
    assert.equal(webCaptureForScan(scan({ photo: 'https://images.example.com/omni.jpg' }), CODE, 'linear'), null);
  });

  it('does not treat a street address as the product a barcode search is for', () => {
    assert.deepEqual(
      webCaptureForScan({ name: '45 Clarence St, Sydney NSW 2000', lookup: { code: CODE, status: 'not-found' } }, CODE, 'linear'),
      { address: CODE, query: CODE }
    );
  });

  it('opens a QR product page when the photo is missing, and never searches the raw QR text', () => {
    assert.deepEqual(webCaptureForScan(scan({ photo: undefined }), PAGE, 'qr'), { address: PAGE, query: 'Saucony Omni 9' });
    assert.equal(webCaptureForScan(scan({ photo: 'https://images.example.com/omni.jpg' }), PAGE, 'qr'), null);
    assert.equal(webCaptureForScan(scan({ name: 'Ninja BlendBoss', brand: 'Ninja', modelNumber: 'DB351SDANZ', photo: undefined }), QR, 'qr'), null);
    assert.equal(webCaptureForScan(scan({ name: 'Ninja Blast', brand: 'Ninja', photo: undefined }), REGISTER, 'qr'), null);
    assert.equal(webCaptureForScan({ brand: 'Ninja' }, REGISTER, 'qr'), null);
  });

  it('keeps a label-only read on the form', () => {
    assert.equal(webCaptureForScan(scan({ photo: undefined }), '', 'linear'), null);
  });
});
