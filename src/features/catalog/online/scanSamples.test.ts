import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { qrCodeSvg } from '@/lib/qr';

import { parseQrAssetPayload } from './qrPayload';
import { productCodeFromScan } from './scannedCode';
import { SCAN_SAMPLES } from './scanSamples';

describe('scan test samples', () => {
  it('covers the ten harness codes', () => {
    assert.equal(SCAN_SAMPLES.length, 10);
    assert.equal(SCAN_SAMPLES.filter((sample) => sample.group === 'Appliance registration').length, 3);
    assert.equal(SCAN_SAMPLES.filter((sample) => sample.group === 'Power station').length, 2);
    assert.equal(SCAN_SAMPLES.filter((sample) => sample.group === 'GS1 Digital Link').length, 2);
    assert.equal(SCAN_SAMPLES.filter((sample) => sample.group === 'Support page').length, 2);
    assert.equal(SCAN_SAMPLES.filter((sample) => sample.group === 'Labeled text').length, 1);
    assert.equal(JSON.stringify(SCAN_SAMPLES).includes('LG C3'), false);
  });

  it('reads model and serial from a registration link and a GTIN from a GS1 link', () => {
    const ninja = parseQrAssetPayload(SCAN_SAMPLES[0]?.payload ?? '');
    assert.equal(ninja.model, 'DB351');
    assert.equal(ninja.serialNumber, 'R13X3099F3A4');
    assert.match(ninja.sourceUrl ?? '', /registeryourninja\.com/);

    const gtin = productCodeFromScan(SCAN_SAMPLES.find((sample) => sample.id === 'gs1-bosch')?.payload ?? '');
    assert.equal(gtin, '4002515758205');

    const labeled = parseQrAssetPayload(SCAN_SAMPLES.find((sample) => sample.id === 'labeled')?.payload ?? '');
    assert.equal(labeled.model, 'SV28');
    assert.equal(labeled.serialNumber, 'DY-SV28-7781');
    assert.equal(labeled.brand, 'Dyson');
  });

  it('draws an SVG for every sample', () => {
    for (const sample of SCAN_SAMPLES) {
      const svg = qrCodeSvg(sample.payload, '#111111');
      assert.match(svg, /^<svg/);
      assert.match(svg, /<path fill="#111111"/);
    }
  });
});
