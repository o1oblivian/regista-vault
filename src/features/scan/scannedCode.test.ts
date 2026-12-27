import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { findKnownWarranty } from '@/features/catalog/online/knownWarranties';

import {
  bestCode,
  digitalLinkParts,
  gs1Parts,
  isProductNumber,
  linearRole,
  productCodeFromScan,
  readScan,
  scanRouteKind,
  serialFromScan,
} from './scannedCode';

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

describe('scanRouteKind', () => {
  it('keeps UPC, EAN and Code 128 on the barcode path', () => {
    assert.equal(scanRouteKind('ean13', '0194644177744'), 'linear');
    assert.equal(scanRouteKind('code128', 'DB351SDANZ'), 'linear');
    assert.equal(scanRouteKind(undefined, '0194644177744'), 'linear');
  });

  it('keeps a QR payload off the barcode search, except a QR that is only the product number', () => {
    assert.equal(scanRouteKind('qr', 'https://www.saucony.com/en/omni-9'), 'qr');
    assert.equal(scanRouteKind('qr', 'Model: DB351SDANZ\nS/N: R13'), 'qr');
    assert.equal(scanRouteKind('qr', '0194644177744'), 'linear');
    assert.equal(scanRouteKind(undefined, 'https://shop.example.com/products/omni-9'), 'qr');
  });
});

describe('readScan', () => {
  it('keeps a product barcode as a barcode, including one carried in a QR link', () => {
    assert.deepEqual(readScan('0194644177744'), { kind: 'barcode', code: '0194644177744' });
    assert.deepEqual(readScan('https://id.example.com/01/09506000134352/10/ABC'), {
      kind: 'barcode',
      code: '09506000134352',
    });
  });

  it('reads the model and serial from a registration QR code', () => {
    assert.deepEqual(readScan('https://register.example/go?brand=Ninja&model=DB351SDANZ&serial=R13X3099F3A4'), {
      kind: 'item',
      brand: 'Ninja',
      model: 'DB351SDANZ',
      serial: 'R13X3099F3A4',
      search: 'Ninja DB351SDANZ',
    });
  });

  it('reads a model printed into the QR code itself', () => {
    assert.deepEqual(readScan('DB351SDANZ'), { kind: 'item', model: 'DB351SDANZ', search: 'DB351SDANZ' });
    assert.equal(serialFromScan('DB351SDANZ'), 'DB351SDANZ');
    assert.equal(serialFromScan('https://register.example/go?serial=R13X3099F3A4'), 'R13X3099F3A4');
  });

  it('does not treat a website or a Wi-Fi code as a product', () => {
    assert.deepEqual(readScan('https://example.com/manual'), { kind: 'link' });
    assert.deepEqual(readScan('WIFI:S:home;T:WPA;P:secret;;'), { kind: 'link' });
    assert.equal(serialFromScan('https://example.com/manual'), null);
    assert.deepEqual(readScan(''), { kind: 'empty' });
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

describe('digitalLinkParts', () => {
  it('reads the serial and lot from a GS1 Digital Link', () => {
    const link = digitalLinkParts(new URL('https://id.example.com/01/09506000134352/10/LOT-42B/21/SN%20123'));
    assert.deepEqual(link, { gtin: '09506000134352', serial: 'SN 123', lot: 'LOT-42B' });
  });

  it('reads a link with the serial before the lot, and one with only the product number', () => {
    assert.deepEqual(digitalLinkParts(new URL('https://id.example.com/01/09506000134352/21/ABC999/10/L1')), {
      gtin: '09506000134352',
      serial: 'ABC999',
      lot: 'L1',
    });
    assert.deepEqual(digitalLinkParts(new URL('https://id.example.com/01/09506000134352')), { gtin: '09506000134352' });
  });

  it('is not fooled by an ordinary address that happens to have 10 or 21 in its path', () => {
    assert.deepEqual(digitalLinkParts(new URL('https://shop.example.com/10/shoes/21/size')), {});
    assert.deepEqual(digitalLinkParts(new URL('https://id.example.com/01/notdigits/21/ABC')), {});
  });

  it('ignores an oversized or undecodable value', () => {
    assert.deepEqual(digitalLinkParts(new URL('https://id.example.com/01/09506000134352/21/%E0%A4%A')), { gtin: '09506000134352' });
    assert.deepEqual(digitalLinkParts(new URL(`https://id.example.com/01/09506000134352/21/${'A'.repeat(60)}`)), { gtin: '09506000134352' });
  });
});

describe('bestCode', () => {
  it('takes the barcode over a marketing QR, in whichever order they were read', () => {
    assert.equal(bestCode(['https://vmdmx.com/xyz', '4006381333931']), '4006381333931');
    assert.equal(bestCode(['4006381333931', 'https://vmdmx.com/xyz']), '4006381333931');
  });

  it('takes a link that carries a product number over one that does not', () => {
    assert.equal(bestCode(['https://vmdmx.com/xyz', 'https://id.example.com/01/09506000134352/21/SN1']), 'https://id.example.com/01/09506000134352/21/SN1');
  });

  it('falls back to the first code, and to nothing for an empty photo', () => {
    assert.equal(bestCode(['https://vmdmx.com/xyz']), 'https://vmdmx.com/xyz');
    assert.equal(bestCode([]), undefined);
  });
});

describe('isProductNumber', () => {
  it('is true for a barcode and a link with a product number, false for a bare address', () => {
    assert.equal(isProductNumber('4006381333931'), true);
    assert.equal(isProductNumber('https://id.example.com/01/09506000134352'), true);
    assert.equal(isProductNumber('https://vmdmx.com/xyz'), false);
    assert.equal(isProductNumber('S101835-1003'), false);
  });

  it('is true for a GS1 element string carrying a product number', () => {
    assert.equal(isProductNumber('(01)09506000134352(21)SN12345'), true);
  });
});

describe('gs1Parts', () => {
  it('reads the product, serial and lot from a bracketed element string', () => {
    assert.deepEqual(gs1Parts('(01)09506000134352(21)SN12345(10)LOT7'), { gtin: '09506000134352', serial: 'SN12345', lot: 'LOT7' });
    assert.deepEqual(gs1Parts('(01)09506000134352'), { gtin: '09506000134352' });
  });

  it('reads the same string as a Data Matrix delivers it, with a group separator after a variable field', () => {
    const raw = '0109506000134352' + '21SN12345' + '\u001d' + '10LOT7';
    assert.deepEqual(gs1Parts(raw), { gtin: '09506000134352', serial: 'SN12345', lot: 'LOT7' });
    assert.deepEqual(gs1Parts(`]d2${raw}`), { gtin: '09506000134352', serial: 'SN12345', lot: 'LOT7' });
  });

  it('reads fixed-length dates and keeps them apart from the lot and serial', () => {
    assert.deepEqual(gs1Parts('0109506000134352' + '17261231' + '10LOT7'), {
      gtin: '09506000134352',
      lot: 'LOT7',
      expiryDate: '2026-12-31',
    });
    assert.deepEqual(gs1Parts('(01)09506000134352(11)250101(13)250102(15)261230(17)271231(240)PART-9(241)CUST-4'), {
      gtin: '09506000134352',
      part: 'PART-9',
      manufactureDate: '2025-01-01',
      expiryDate: '2027-12-31',
    });
  });

  it('refuses a string whose product number has the wrong check digit', () => {
    assert.equal(gs1Parts('(01)09506000134353(21)SN12345'), null);
    assert.equal(gs1Parts('0109506000134353' + '21SN12345'), null);
  });

  it('refuses text that is not an element string', () => {
    assert.equal(gs1Parts('0194644177744'), null);
    assert.equal(gs1Parts('Model: DB351SDANZ'), null);
    assert.equal(gs1Parts(''), null);
  });
});

describe('productCodeFromScan on a GS1 element string', () => {
  it('returns the product number inside it', () => {
    assert.equal(productCodeFromScan('(01)09506000134352(21)SN12345'), '09506000134352');
  });
});

describe('linearRole', () => {
  it('trusts a UPC or EAN symbol as a product number', () => {
    assert.equal(linearRole('ean13', '4006381333931'), 'product');
    assert.equal(linearRole('upc_a', '036000291452'), 'product');
    assert.equal(linearRole('ean8', '96385074'), 'product');
    assert.equal(linearRole('upc_e', '04252614'), 'product');
  });

  it('calls a Code 128 or Code 39 value that is not a number a serial', () => {
    assert.equal(linearRole('code128', 'R13X3099F3A4'), 'identifier');
    assert.equal(linearRole('code39', 'DB351SDANZ'), 'identifier');
    assert.equal(linearRole('code128', 'SN-2024/7788'), 'identifier');
  });

  it('calls a number in Code 128 a product only when it is a real GTIN', () => {
    assert.equal(linearRole('code128', '4006381333931'), 'product');
    assert.equal(linearRole('code128', '4006381333932'), 'identifier');
    assert.equal(linearRole('code128', '123456789'), 'identifier');
  });

  it('drops an ITF number with a wrong check digit, which is how that symbol fails on stripes', () => {
    assert.equal(linearRole('itf14', '04006381333934'), 'misread');
    assert.equal(linearRole('itf14', '09506000134352'), 'product');
  });

  it('drops a value too short to be a code', () => {
    assert.equal(linearRole('code128', 'AB1'), 'misread');
    assert.equal(linearRole('code39', ''), 'misread');
    assert.equal(linearRole('code128', '123'), 'misread');
  });

  it('keeps a bare product-length number a product when the symbol is not known', () => {
    assert.equal(linearRole(undefined, '0194644177744'), 'product');
  });

  it('keeps routing a link or structured text as it always was', () => {
    assert.equal(linearRole('code128', 'https://example.com/p?x=1'), 'product');
  });
});
