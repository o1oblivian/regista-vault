import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { barcodeSearchQuery, productPageUrl, searchHint, webCaptureForScan, type ScanWebInput } from './scanWebFallback';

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
    const named = `"${CODE}" OR ${CODE} product Saucony Omni 9 S101835-1003`;
    assert.deepEqual(webCaptureForScan(scan({ photo: undefined, lookup: { code: CODE, status: 'found' } }), CODE, 'linear'), {
      address: named,
      query: 'Saucony Omni 9',
    });
    assert.deepEqual(
      webCaptureForScan(scan({ photo: 'https://images.example.com/omni.jpg', lookup: { code: CODE, status: 'not-found' } }), CODE, 'linear'),
      { address: named, query: 'Saucony Omni 9' }
    );
    assert.equal(barcodeSearchQuery(CODE, ''), `"${CODE}" OR ${CODE} product`);
    assert.deepEqual(webCaptureForScan({}, CODE, 'linear'), { address: `"${CODE}" OR ${CODE} product`, query: '' });
    assert.deepEqual(webCaptureForScan({}, '0 194252 098431', 'linear'), { address: `"${CODE}" OR ${CODE} product`, query: '' });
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
      { address: `"${CODE}" OR ${CODE} product`, query: '' }
    );
  });

  it('opens a QR address exactly, and never searches structured QR text raw', () => {
    assert.deepEqual(webCaptureForScan(scan({ photo: undefined }), PAGE, 'qr'), { address: PAGE, query: 'Saucony Omni 9' });
    assert.deepEqual(webCaptureForScan(scan({ photo: 'https://images.example.com/omni.jpg' }), PAGE, 'qr'), {
      address: PAGE,
      query: 'Saucony Omni 9',
    });
    assert.deepEqual(
      webCaptureForScan(scan({ name: 'Ninja BlendBoss', brand: 'Ninja', modelNumber: 'DB351SDANZ', photo: undefined }), QR, 'qr'),
      { address: 'Ninja BlendBoss', query: 'Ninja BlendBoss' }
    );
    assert.equal(
      webCaptureForScan(scan({ name: 'Ninja BlendBoss', brand: 'Ninja', modelNumber: 'DB351SDANZ', photo: 'file:///cropped.jpg' }), QR, 'qr'),
      null
    );
    assert.deepEqual(webCaptureForScan(scan({ name: 'Ninja Blast', brand: 'Ninja', photo: undefined }), REGISTER, 'qr'), {
      address: REGISTER,
      query: 'Ninja Blast',
    });
    assert.equal(webCaptureForScan({ brand: 'Ninja' }, REGISTER, 'qr')?.address, REGISTER);
  });

  it('searches the product words when a label has a name and no photo', () => {
    assert.deepEqual(webCaptureForScan(scan({ photo: undefined }), '', 'linear'), {
      address: 'Saucony Omni 9',
      query: 'Saucony Omni 9',
    });
    assert.equal(webCaptureForScan(scan({ photo: 'file:///label.jpg' }), '', 'linear'), null);
  });

  it('prefers a finished barcode, and uses a product-page QR when the barcode did not finish', () => {
    const home = 'https://www.saucony.com/';
    const finished = scan({ photo: 'https://images.example.com/omni.jpg', lookup: { code: CODE, status: 'found' } });
    assert.equal(webCaptureForScan(finished, CODE, 'linear', home), null);
    assert.equal(webCaptureForScan(scan({ photo: undefined, lookup: { code: CODE, status: 'found' } }), CODE, 'linear', PAGE)?.address, PAGE);
    assert.equal(
      webCaptureForScan(scan({ photo: undefined, lookup: { code: CODE, status: 'found' } }), CODE, 'linear', home)?.address,
      `"${CODE}" OR ${CODE} product Saucony Omni 9 S101835-1003`
    );
    assert.equal(webCaptureForScan({ lookup: { code: CODE, status: 'not-found' } }, CODE, 'linear', home)?.address, home);
  });
});
