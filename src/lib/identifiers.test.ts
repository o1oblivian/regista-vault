import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { catalogCode, expandUpcE, findGtinInText, findImei, findMac, gtinCheckDigit, gtinKey, isValidGtin, isValidImei, luhnValid, normalizeImei, normalizeMac, normalizeVin } from './identifiers';

describe('IMEI', () => {
  it('passes the check digit for a real IMEI and fails when one digit is off', () => {
    assert.equal(isValidImei('490154203237518'), true);
    assert.equal(isValidImei('490154203237519'), false);
    assert.equal(isValidImei('490154203237581'), false);
  });

  it('ignores spaces, dashes and slashes, and needs exactly fifteen digits', () => {
    assert.equal(isValidImei('49-015420-323751-8'), true);
    assert.equal(isValidImei('49 015420 323751 8'), true);
    assert.equal(isValidImei('4901542032375'), false);
    assert.equal(normalizeImei('49-015420-323751-8'), '490154203237518');
  });

  it('finds the IMEI in the middle of label text, and not a number that fails its check', () => {
    assert.equal(findImei('Model A3295\nIMEI 49 015420 323751 8\nS/N F2LXK1V9QH'), '490154203237518');
    assert.equal(findImei('IMEI 490154203237519'), undefined);
    assert.equal(findImei('no digits here'), undefined);
  });

  it('does not take a longer number for an IMEI', () => {
    assert.equal(findImei('4901542032375181234'), undefined);
  });

  it('luhnValid rejects anything that is not digits', () => {
    assert.equal(luhnValid(''), false);
    assert.equal(luhnValid('12a4'), false);
  });
});

describe('MAC address', () => {
  it('writes twelve hexadecimal digits as AA:BB:CC:DD:EE:FF', () => {
    assert.equal(normalizeMac('a4:83:e7:12:34:56'), 'A4:83:E7:12:34:56');
    assert.equal(normalizeMac('a483.e712.3456'), 'A4:83:E7:12:34:56');
    assert.equal(normalizeMac('A483E7123456'), 'A4:83:E7:12:34:56');
  });

  it('returns nothing for text that is not a MAC address', () => {
    assert.equal(normalizeMac('A483E71234'), '');
    assert.equal(normalizeMac('G483E7123456'), '');
  });

  it('finds one inside a label', () => {
    assert.equal(findMac('WAN MAC: a4-83-e7-12-34-56  Wi-Fi'), 'A4:83:E7:12:34:56');
    assert.equal(findMac('nothing'), undefined);
  });
});

describe('VIN', () => {
  it('accepts 17 characters without I, O or Q, in any case', () => {
    assert.equal(normalizeVin('1hgcm82633a004352'), '1HGCM82633A004352');
  });

  it('rejects the wrong length and the forbidden letters', () => {
    assert.equal(normalizeVin('1HGCM82633A00435'), '');
    assert.equal(normalizeVin('1HGCM82633A00435O'), '');
  });
});

describe('GTIN check digit', () => {
  it('accepts EAN-13, UPC-A and EAN-8 with the right digit', () => {
    assert.equal(isValidGtin('4006381333931'), true);
    assert.equal(isValidGtin('036000291452'), true);
    assert.equal(isValidGtin('96385074'), true);
  });

  it('rejects a misread digit and an odd length', () => {
    assert.equal(isValidGtin('4006381333932'), false);
    assert.equal(isValidGtin('400638133393'), false);
    assert.equal(isValidGtin('40063813339a1'), false);
  });

  it('works out the digit a body needs', () => {
    assert.equal(gtinCheckDigit('400638133393'), 1);
    assert.equal(gtinCheckDigit('03600029145'), 2);
    assert.equal(gtinCheckDigit('123'), undefined);
  });
});

describe('findGtinInText', () => {
  it('reads a barcode number printed under its bars, grouped or not', () => {
    assert.equal(findGtinInText('Saucony\n4 006381 333931\nMade in Vietnam'), '4006381333931');
    assert.equal(findGtinInText('UPC 0 36000 29145 2'), '036000291452');
    assert.equal(findGtinInText('4006381333931'), '4006381333931');
  });

  it('rejects a run whose check digit is wrong, such as a misread digit', () => {
    assert.equal(findGtinInText('4 006381 333932'), undefined);
  });

  it('does not take part of a longer number, such as an IMEI', () => {
    assert.equal(findGtinInText('IMEI 490154203237518'), undefined);
    assert.equal(findGtinInText('IMEI 49 015420 323751 8'), undefined);
  });

  it('finds nothing in text with no long number', () => {
    assert.equal(findGtinInText('Progrid Omni 9 S101835-1003'), undefined);
    assert.equal(findGtinInText(''), undefined);
  });
});

describe('expandUpcE', () => {
  it('expands the zero-suppressed code to the UPC-A catalogs list', () => {
    // The worked examples for each of the ways a UPC-E compresses its UPC-A.
    assert.equal(expandUpcE('04252614'), '042100005264');
    assert.equal(expandUpcE('01234565'), '012345000065');
    assert.equal(expandUpcE('01234505'), '012000003455');
  });

  it('returns nothing when the digits are not a UPC-E', () => {
    // Number system 2 to 9 is not used by UPC-E.
    assert.equal(expandUpcE('24252614'), undefined);
    // The check digit of the expanded UPC-A is wrong, so this is a misread.
    assert.equal(expandUpcE('04252615'), undefined);
    assert.equal(expandUpcE('0425261'), undefined);
    assert.equal(expandUpcE('042526144'), undefined);
    assert.equal(expandUpcE('0425261A'), undefined);
  });
});

describe('catalogCode', () => {
  it('expands a number only when the camera said it was a UPC-E', () => {
    assert.equal(catalogCode('04252614', 'upc_e'), '042100005264');
    assert.equal(catalogCode('04252614', 'UPC-E'), '042100005264');
    assert.equal(catalogCode('04252614', 'ean8'), '04252614');
    assert.equal(catalogCode('04252614'), '04252614');
  });

  it('leaves a UPC-E that does not expand exactly as it was read', () => {
    assert.equal(catalogCode('04252615', 'upc_e'), '04252615');
    assert.equal(catalogCode('4006381333931', 'ean13'), '4006381333931');
  });
});

describe('gtinKey', () => {
  it('gives one key to a product however many leading zeros its barcode was printed with', () => {
    assert.equal(gtinKey('036000291452'), '36000291452');
    assert.equal(gtinKey('0036000291452'), '36000291452');
    assert.equal(gtinKey('00036000291452'), '36000291452');
    assert.equal(gtinKey(' 036000291452 '), '36000291452');
    assert.equal(gtinKey('4006381333931'), '4006381333931');
  });

  it('gives nothing for text that is not a barcode number', () => {
    assert.equal(gtinKey(undefined), '');
    assert.equal(gtinKey(''), '');
    assert.equal(gtinKey('DB351SDANZ'), '');
    assert.equal(gtinKey('123456'), '');
    assert.equal(gtinKey('123456789012345'), '');
  });
});
