import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { findKnownWarranty } from './knownWarranties';
import { productCodeFromScan } from './scannedCode';

describe('productCodeFromScan', () => {
  it('accepts plain EAN and UPC numbers', () => {
    assert.equal(productCodeFromScan('0194644177744'), '0194644177744');
    assert.equal(productCodeFromScan(' 622356714341 '), '622356714341');
    assert.equal(productCodeFromScan('96385074'), '96385074');
  });

  it('reads the GTIN out of a GS1 Digital Link QR code', () => {
    assert.equal(productCodeFromScan('https://id.example.com/01/09506000134352/10/ABC'), '09506000134352');
  });

  it('reads a barcode number from a web address parameter', () => {
    assert.equal(productCodeFromScan('https://shop.example.com/p?ean=0622356376938'), '0622356376938');
  });

  it('rejects anything that is not a product code', () => {
    assert.equal(productCodeFromScan('https://example.com/manual'), null);
    assert.equal(productCodeFromScan('WIFI:S:home;T:WPA;P:secret;;'), null);
    assert.equal(productCodeFromScan('12345'), null);
    assert.equal(productCodeFromScan(''), null);
  });
});

describe('findKnownWarranty', () => {
  it('knows the Anker SOLIX F3800 carries a 5-year warranty', () => {
    const found = findKnownWarranty({
      title: 'Anker SOLIX F3800 Whole-Home Backup Power Station(3.8kWh-58.8kWh) - Dark Gray',
      brand: 'Anker SOLIX',
      model: 'SOLIX-90-PS',
    });
    assert.equal(found?.months, 60);
  });

  it('knows the Ninja BlendBOSS carries a 1-year warranty', () => {
    const found = findKnownWarranty({
      title: 'Ninja BlendBOSS Tumbler Blender with 26-oz. Travel Tumbler, Blue',
      brand: 'Ninja',
      model: 'DB351BL',
    });
    assert.equal(found?.months, 12);
  });

  it('does not guess for a product it has no entry for', () => {
    assert.equal(findKnownWarranty({ title: 'Anker USB-C Cable', brand: 'Anker', model: 'A8012' }), null);
    assert.equal(findKnownWarranty({ title: 'Sonos Era 300', brand: 'Sonos', model: 'E30' }), null);
  });
});
