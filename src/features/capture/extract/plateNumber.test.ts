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
    assert.equal(numberFromScan('0194252098431', undefined, 'model'), '0194252098431');
    assert.equal(numberFromScan('0194252098431', undefined, 'serial'), '0194252098431');
    assert.equal(numberFromScan('DB351SDANZ', undefined, 'serial'), 'DB351SDANZ');
  });

  it('prefers the printed label over the code, and still only that field', () => {
    assert.equal(numberFromScan('0194252098431', PLATE, 'model'), 'DB351SDANZ');
    assert.equal(numberFromScan('0194252098431', 'S/N: R13X3099F3A4', 'model'), undefined);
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
