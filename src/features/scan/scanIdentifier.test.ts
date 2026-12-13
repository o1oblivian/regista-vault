import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { withScanIdentifier } from './scanIdentifier';
import type { ResolvedScan } from './scanTypes';

const bare: ResolvedScan = { specs: [] };

describe('withScanIdentifier', () => {
  it('puts a serial printed as bars into Serial', () => {
    assert.equal(withScanIdentifier(bare, 'R13X3099F3A4').serialNumber, 'R13X3099F3A4');
  });

  it('does not touch the name, model or specs', () => {
    const scan: ResolvedScan = { name: 'Blender', modelNumber: 'BL770', specs: [{ key: 'Colour', value: 'Red' }] };
    const placed = withScanIdentifier(scan, 'R13X3099F3A4');
    assert.equal(placed.name, 'Blender');
    assert.equal(placed.modelNumber, 'BL770');
    assert.deepEqual(placed.specs, scan.specs);
  });

  it('leaves the scan alone when the barcode is the model the label named', () => {
    const scan: ResolvedScan = { modelNumber: 'DB351SDANZ', specs: [] };
    assert.equal(withScanIdentifier(scan, 'db351-sdanz'), scan);
  });

  it('leaves the scan alone when the barcode is the serial already found', () => {
    const scan: ResolvedScan = { serialNumber: 'R13X3099F3A4', specs: [] };
    assert.equal(withScanIdentifier(scan, 'R13X 3099F3A4'), scan);
  });

  it('keeps the barcode as a label code when the label has a different serial', () => {
    const scan: ResolvedScan = { serialNumber: 'AAA11111', specs: [] };
    const placed = withScanIdentifier(scan, 'R13X3099F3A4');
    assert.equal(placed.serialNumber, 'AAA11111');
    assert.deepEqual(placed.specs, [{ key: 'Label code', value: 'R13X3099F3A4' }]);
  });

  it('replaces a batch number that was standing in for a missing serial', () => {
    const scan: ResolvedScan = { serialNumber: 'PO4700637748', specs: [{ key: 'Batch / PO', value: 'PO4700637748' }] };
    const placed = withScanIdentifier(scan, 'R13X3099F3A4', 'PO4700637748\nSaucony');
    assert.equal(placed.serialNumber, 'R13X3099F3A4');
    assert.deepEqual(placed.specs, [{ key: 'Batch / PO', value: 'PO4700637748' }]);
  });

  it('ignores an empty code', () => {
    assert.equal(withScanIdentifier(bare, '   '), bare);
  });
});
