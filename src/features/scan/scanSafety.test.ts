import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';

import { parseQrAssetPayload } from './qrPayload';
import { scanFormParams } from './scanForm';
import { pageUrlForScan } from './scanPage';
import { resolveScan } from './scanResolution';
import { type ScanDeps } from './scanTypes';

function network(overrides: Partial<ScanDeps> = {}) {
  const calls: string[] = [];
  const deps: ScanDeps = {
    lookupBarcode: async (code) => {
      calls.push(`lookup:${code}`);
      return null;
    },
    fetchPage: async (url) => {
      calls.push(`fetch:${url}`);
      return null;
    },
    lookupCatalog: async (query) => {
      calls.push(`catalog:${query.brand ?? ''}:${query.model ?? ''}:${query.gtin ?? ''}`);
      return null;
    },
    searchProducts: async (query) => {
      calls.push(`search:${query}`);
      return [];
    },
    ...overrides,
  };
  return { calls, deps };
}

const NOT_PRODUCTS = [
  'WIFI:S:home;T:WPA;P:hunter2;;',
  'otpauth://totp/Acme:me@example.com?secret=JBSWY3DPEHPK3PXP',
  'BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nTEL:+15551234567\nEND:VCARD',
  'MECARD:N:Ada;TEL:123;;',
  'mailto:support@example.com?subject=Model: X100',
  'geo:37.78,-122.41',
  'tel:+15551234567',
  '{"model":"DB351SDANZ","serial":"R13X',
  '[{"model":"X1"',
  'fb://profile/123',
  'javascript:alert(1)',
  'vbscript:msgbox(1)',
  'data:text/html,<script>alert(1)</script>',
  'file:///etc/passwd',
  '(01)123',
];

describe('parseQrAssetPayload on a code that is not a product', () => {
  it('reads nothing from a Wi-Fi code, a sign-in secret, a contact card, an email, a place or broken JSON', () => {
    for (const text of NOT_PRODUCTS) assert.deepEqual(parseQrAssetPayload(text), {}, text);
  });

  it('still reads real structured payloads', () => {
    assert.equal(parseQrAssetPayload('{"model":"DB351SDANZ","serial":"R13X3099F3A4"}').model, 'DB351SDANZ');
    assert.equal(parseQrAssetPayload('Model: DB351SDANZ\nS/N: R13X3099F3A4').serialNumber, 'R13X3099F3A4');
  });
});

describe('parseQrAssetPayload on a GS1 element string', () => {
  it('takes the serial, and keeps the lot as a batch spec', () => {
    const payload = parseQrAssetPayload('(01)09506000134352(21)SN12345(10)LOT7');
    assert.equal(payload.serialNumber, 'SN12345');
    assert.deepEqual(payload.specs, [{ key: 'Batch / PO', value: 'LOT7' }]);
  });

  it('reads the unbracketed form a Data Matrix delivers', () => {
    const payload = parseQrAssetPayload('0109506000134352' + '21SN12345' + '\u001d' + '10LOT7');
    assert.equal(payload.serialNumber, 'SN12345');
  });

  it('reads nothing when the product number has a wrong check digit', () => {
    assert.deepEqual(parseQrAssetPayload('(01)09506000134353(21)SN12345'), {});
  });
});

describe('resolveScan on a code that is not a product', () => {
  it('names nothing, saves no spec and asks no catalog, whatever the code carried', async () => {
    for (const text of NOT_PRODUCTS) {
      const { calls, deps } = network();
      const scan = await resolveScan(text, deps);
      const params = scanFormParams(scan);
      assert.deepEqual(calls, [], text);
      assert.equal(params.name, undefined, text);
      assert.equal(params.modelNumber, undefined, text);
      assert.equal(params.serialNumber, undefined, text);
      assert.equal(params.specsJson, undefined, text);
      assert.ok(!JSON.stringify(scan).includes('hunter2'), text);
      assert.ok(!JSON.stringify(scan).includes('JBSWY3DPEHPK3PXP'), text);
    }
  });
});

describe('pageUrlForScan', () => {
  it('is the address a link would be fetched from, and nothing for any other scan', () => {
    assert.equal(pageUrlForScan('https://shop.example.com/p/1'), 'https://shop.example.com/p/1');
    assert.equal(pageUrlForScan('0194644177744'), undefined);
    assert.equal(pageUrlForScan('Model: DB351SDANZ'), undefined);
    assert.equal(pageUrlForScan('WIFI:S:home;T:WPA;P:hunter2;;'), undefined);
    assert.equal(pageUrlForScan('javascript:alert(1)'), undefined);
  });
});

describe('a number on the label that is a product barcode', () => {
  it('is not the serial, but a long number with a wrong check digit is', async () => {
    const barcode = await resolveScan('', network().deps, 'Model: BL770\nS/N: 036000291452');
    assert.equal(barcode.serialNumber, undefined);
    const serial = await resolveScan('', network().deps, 'Model: BL770\nS/N: 036000291453');
    assert.equal(serial.serialNumber, '036000291453');
  });
});

describe('the follow-up catalog lookup', () => {
  const listing: OnlineProduct = { id: '0194252098431', title: 'Ninja BlendBoss', brand: 'Ninja', model: 'DB351', categoryPath: 'Kitchen' };

  it('waits no longer than every other stage when the catalog does not answer', { timeout: 10_000 }, async () => {
    const timers = mock.timers;
    timers.enable({ apis: ['setTimeout'] });
    try {
      const { calls, deps } = network({
        lookupBarcode: async () => listing,
        // The first look (by barcode alone) answers at once. The second, once the listing names brand and model, hangs.
        lookupCatalog: async (query) => {
          calls.push(`catalog:${query.brand ?? ''}:${query.model ?? ''}:${query.gtin ?? ''}`);
          return query.brand ? new Promise<never>(() => {}) : null;
        },
      });
      let settled = false;
      const pending = resolveScan('0194252098431', deps).then((scan) => {
        settled = true;
        return scan;
      });
      for (let turn = 0; turn < 50 && !settled; turn += 1) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        timers.tick(3_500);
      }
      const scan = await pending;
      assert.equal(settled, true);
      assert.ok(calls.some((call) => call.startsWith('catalog:Ninja:DB351')), 'the follow-up lookup was made');
      assert.equal(scan.modelNumber, 'DB351');
    } finally {
      timers.reset();
    }
  });
});
