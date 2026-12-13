import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { findModel, findSerial } from './parseDocumentText';

describe('findSerial: how a plate writes the label', () => {
  it('reads a label that ends in a full stop, with the separator after it', () => {
    assert.equal(findSerial('Serial No.: R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('Serial No. R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('SER.NO: R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('SER. NO. R13X3099F3A4'), 'R13X3099F3A4');
  });

  it('reads the short forms', () => {
    assert.equal(findSerial('SER: R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('SER. R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('S.N. R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('S.N.: R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('S/N R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('S/N# R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('SN: R13X3099F3A4'), 'R13X3099F3A4');
  });

  it('still reads the long forms it always did', () => {
    assert.equal(findSerial('Serial Number: R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('Serial # R13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('Serial: R13X3099F3A4'), 'R13X3099F3A4');
  });

  it('takes the number on the line below a bare label that ends in a full stop', () => {
    assert.equal(findSerial('Serial No.\nR13X3099F3A4'), 'R13X3099F3A4');
    assert.equal(findSerial('S.N.\nR13X3099F3A4'), 'R13X3099F3A4');
  });

  it('does not take an ordinary word that begins like a label', () => {
    assert.equal(findSerial('Service center: 1800 123 4567'), undefined);
    assert.equal(findSerial('Snapshot ABC12345'), undefined);
    assert.equal(findSerial('Series 7 Watch'), undefined);
  });
});

describe('findModel: how a plate writes the label', () => {
  it('reads a label that ends in a full stop, with the separator after it', () => {
    assert.equal(findModel('Model No.: DB351SDANZ'), 'DB351SDANZ');
    assert.equal(findModel('Model No. DB351SDANZ'), 'DB351SDANZ');
    assert.equal(findModel('MOD. DB351SDANZ'), 'DB351SDANZ');
    assert.equal(findModel('Type No.: DB351SDANZ'), 'DB351SDANZ');
  });

  it('still reads the long forms it always did', () => {
    assert.equal(findModel('Model: DB351SDANZ'), 'DB351SDANZ');
    assert.equal(findModel('Model Number: DB351SDANZ'), 'DB351SDANZ');
    assert.equal(findModel('Model # DB351SDANZ'), 'DB351SDANZ');
    assert.equal(findModel('Model DB351SDANZ'), 'DB351SDANZ');
  });

  it('takes the number on the line below a bare label that ends in a full stop', () => {
    assert.equal(findModel('Model No.\nDB351SDANZ'), 'DB351SDANZ');
  });
});
