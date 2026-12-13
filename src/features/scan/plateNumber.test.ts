import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { numberFromScan } from './plateNumber';

const PLATE = ['Model: DB351SDANZ', 'S/N: R13X3099F3A4'].join('\n');

describe('numberFromScan', () => {
  it('copies only the number the pin asked for from a code that carries both', () => {
    assert.equal(numberFromScan(PLATE, undefined, 'model'), 'DB351SDANZ');
    assert.equal(numberFromScan(PLATE, undefined, 'serial'), 'R13X3099F3A4');
    const link = 'https://www.registryourninja.com/?m=DB351SDANZ&s=R13X3099F3A4';
    assert.equal(numberFromScan(link, undefined, 'model'), 'DB351SDANZ');
    assert.equal(numberFromScan(link, undefined, 'serial'), 'R13X3099F3A4');
  });

  it('copies a single scanned number into the field the pin was on', () => {
    assert.equal(numberFromScan('DB351SDANZ', undefined, 'serial'), 'DB351SDANZ');
    assert.equal(numberFromScan('R13X3099F3A4', undefined, 'serial'), 'R13X3099F3A4');
    // A run of digits that is not a product barcode (its check digit is wrong) is a serial number.
    assert.equal(numberFromScan('0194252098432', undefined, 'serial'), '0194252098432');
    assert.equal(numberFromScan('123456789', undefined, 'serial'), '123456789');
  });

  it('never copies a product barcode into the Model or the Serial field', () => {
    // 0194252098431 and 036000291452 both carry a correct check digit: they name the product, not this unit.
    assert.equal(numberFromScan('0194252098431', undefined, 'model'), undefined);
    assert.equal(numberFromScan('0194252098431', undefined, 'serial'), undefined);
    assert.equal(numberFromScan('036000291452', undefined, 'serial'), undefined);
    assert.equal(numberFromScan('4006381333931', undefined, 'model'), undefined);
  });

  it('prefers the printed label over the code, and still only that field', () => {
    assert.equal(numberFromScan('0194252098431', PLATE, 'model'), 'DB351SDANZ');
    assert.equal(numberFromScan('0194252098431', PLATE, 'serial'), 'R13X3099F3A4');
    assert.equal(numberFromScan('0194252098431', 'S/N: R13X3099F3A4', 'model'), undefined);
  });

  it('reads a serial label that ends in a full stop or has the separator after the abbreviation', () => {
    assert.equal(numberFromScan('', 'Serial No.: R13X3099F3A4', 'serial'), 'R13X3099F3A4');
    assert.equal(numberFromScan('', 'SER: R13X3099F3A4', 'serial'), 'R13X3099F3A4');
    assert.equal(numberFromScan('', 'S.N. R13X3099F3A4', 'serial'), 'R13X3099F3A4');
    assert.equal(numberFromScan('', 'Model No.: DB351SDANZ', 'model'), 'DB351SDANZ');
  });

  it('does not take a rating or a regulatory mark for the model', () => {
    const plate = ['Pro Blender', '50/60Hz 1200W', 'FCC ID: 2AB12-XY99', 'IC: 1234A-XY99', 'RCM E247021'].join('\n');
    assert.equal(numberFromScan('', plate, 'model'), undefined);
  });

  it('reads a printed plate that names the model and the serial, with no barcode', () => {
    const hp = ['HP Pavilion x360 Convertible Model 14-dy0174TU', 'ProdID 4Z126PA#ABG S/N# 8CG207626C'].join('\n');
    assert.equal(numberFromScan('', hp, 'model'), '14-DY0174TU');
    assert.equal(numberFromScan('', hp, 'serial'), '8CG207626C');
  });

  it('copies nothing when the scan has no number', () => {
    assert.equal(numberFromScan('', undefined, 'model'), undefined);
    assert.equal(numberFromScan('https://example.com/en', undefined, 'serial'), undefined);
  });
});
