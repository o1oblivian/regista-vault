import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';
import { normalizeGtin } from '@/lib/identifiers';

import { parseQrAssetPayload } from './qrPayload';
import { paramsForNewItem, applyResolvedScan } from './scanForm';
import { resolveScan } from './scanResolution';
import { type ScanDeps } from './scanTypes';
import { digitalLinkParts, productCodeFromScan } from './scannedCode';

const GTIN = '09506000134352';
const UPC = '036000291452';

function deps(overrides: Partial<ScanDeps> = {}): ScanDeps {
  return {
    lookupBarcode: async () => null,
    fetchPage: async () => null,
    lookupCatalog: async () => null,
    searchProducts: async () => [],
    ...overrides,
  };
}

describe('barcode and QR payload parsing', () => {
  it('normalizes spaced UPC/EAN and GTIN-14 forms without losing the printed length', () => {
    assert.equal(normalizeGtin('0 36000 29145 2'), UPC);
    assert.equal(normalizeGtin('0-36000-29145-2'), UPC);
    assert.equal(productCodeFromScan('0 36000 29145 2'), UPC);
    assert.equal(productCodeFromScan('0036000291452'), '0036000291452');
    assert.equal(productCodeFromScan('00036000291452'), '00036000291452');
    assert.equal(normalizeGtin('036000291453'), undefined);
  });

  it('separates GS1 GTIN, serial, lot, part/variant and manufacture/expiry dates', () => {
    const payload = parseQrAssetPayload(
      `(01)${GTIN}(21)SN-123(10)LOT-7(11)250101(17)261231(240)PART-9`
    );
    assert.equal(payload.gtin, GTIN);
    assert.equal(payload.serialNumber, 'SN-123');
    assert.equal(payload.model, 'PART-9');
    assert.equal(payload.batchLot, 'LOT-7');
    assert.equal(payload.manufactureDate, '2025-01-01');
    assert.equal(payload.expiryDate, '2026-12-31');
    assert.deepEqual(payload.specs, [{ key: 'Batch / PO', value: 'LOT-7' }]);
  });

  it('reads the unbracketed Data Matrix form and GS1 Digital Link path/query forms', () => {
    const raw = parseQrAssetPayload(`01${GTIN}11250101` + `17261231` + `21SN-123` + `\u001d` + '10LOT-7');
    assert.equal(raw.gtin, GTIN);
    assert.equal(raw.serialNumber, 'SN-123');
    assert.equal(raw.batchLot, 'LOT-7');
    assert.equal(raw.manufactureDate, '2025-01-01');
    assert.equal(raw.expiryDate, '2026-12-31');

    const link = new URL(`https://id.example.test/01/${GTIN}/21/SN-123/10/LOT-7/240/PART-9/17/261231`);
    assert.deepEqual(digitalLinkParts(link), {
      gtin: GTIN,
      serial: 'SN-123',
      lot: 'LOT-7',
      part: 'PART-9',
      expiryDate: '2026-12-31',
    });
    const fromPath = parseQrAssetPayload(link.toString());
    assert.equal(fromPath.sourceUrl, link.toString());
    assert.equal(fromPath.gtin, GTIN);
    assert.equal(fromPath.serialNumber, 'SN-123');
    assert.equal(fromPath.batchLot, 'LOT-7');
    assert.equal(fromPath.model, 'PART-9');
    assert.equal(fromPath.expiryDate, '2026-12-31');

    const fromQuery = parseQrAssetPayload(`https://id.example.test/?01=${GTIN}&21=SN-123&10=LOT-7&17=261231`);
    assert.equal(fromQuery.gtin, GTIN);
    assert.equal(fromQuery.serialNumber, 'SN-123');
    assert.equal(fromQuery.batchLot, 'LOT-7');
    assert.equal(fromQuery.expiryDate, '2026-12-31');
  });

  it('reads JSON QR payloads without mixing GTIN, serial, model, lot, dates and links', () => {
    const payload = parseQrAssetPayload(
      JSON.stringify({
        gtin: '0 36000 29145 2',
        serial: 'SN-123',
        part: 'PART-9',
        batch: 'LOT-7',
        manufactureDate: '2025-01-01',
        expiryDate: '2027-12-31',
        brand: 'Sample Brand',
        url: 'https://page.example.test/p/1',
        manualUrl: 'https://manual.example.test/guide',
      })
    );
    assert.equal(payload.gtin, UPC);
    assert.equal(payload.serialNumber, 'SN-123');
    assert.equal(payload.model, 'PART-9');
    assert.equal(payload.batchLot, 'LOT-7');
    assert.equal(payload.manufactureDate, '2025-01-01');
    assert.equal(payload.expiryDate, '2027-12-31');
    assert.equal(payload.brand, 'Sample Brand');
    assert.equal(payload.sourceUrl, 'https://page.example.test/p/1');
    assert.equal(payload.manualUrl, 'https://manual.example.test/guide');
  });
});

describe('cascading scan enrichment', () => {
  const listing: OnlineProduct = {
    id: GTIN,
    title: 'Generic Storage Device',
    brand: 'Sample Brand',
    model: 'CATALOG-MODEL',
    categoryPath: 'Home > Storage',
  };

  it('keeps deterministic payload fields and enriches only missing ones from the lookup', async () => {
    const looked: string[] = [];
    const scan = await resolveScan(`(01)${GTIN}(21)SN-123(10)LOT-7(11)250101(17)261231(240)PART-9`, deps({
      lookupBarcode: async (code) => {
        looked.push(code);
        return listing;
      },
    }));
    assert.deepEqual(looked, [GTIN]);
    assert.equal(scan.gtin, GTIN);
    assert.equal(scan.serialNumber, 'SN-123');
    assert.equal(scan.batchLot, 'LOT-7');
    assert.equal(scan.manufactureDate, '2025-01-01');
    assert.equal(scan.expiryDate, '2026-12-31');
    assert.equal(scan.modelNumber, 'PART-9');
    assert.equal(scan.brand, 'Sample Brand');
    assert.equal(scan.name, 'Generic Storage Device');
    const spec = (key: string) => scan.specs.find((row) => row.key === key)?.value;
    assert.equal(spec('Barcode'), GTIN);
    assert.equal(spec('Batch / PO'), 'LOT-7');
    assert.equal(spec('Manufacture date'), '2025-01-01');
    assert.equal(spec('Expiry'), '2026-12-31');
    assert.notEqual(scan.serialNumber, scan.modelNumber);
    assert.notEqual(scan.batchLot, scan.serialNumber);
  });

  it('keeps the decoded code and status when the catalog is offline or rate-limited', async () => {
    const busy = await resolveScan(UPC, deps({
      lookupBarcode: async () => {
        throw Object.assign(new Error('rate'), { reason: 'rate_limited' });
      },
    }));
    assert.deepEqual(busy.lookup, { code: UPC, status: 'busy' });
    assert.equal(busy.gtin, UPC);
    assert.equal(busy.specs.find((row) => row.key === 'Barcode')?.value, UPC);
    assert.equal(paramsForNewItem(busy, UPC, '').scanSource, UPC);

    const unlisted = await resolveScan(UPC, deps());
    assert.deepEqual(unlisted.lookup, { code: UPC, status: 'not-found' });
    assert.equal(unlisted.specs.find((row) => row.key === 'Barcode')?.value, UPC);
  });

  it('uses a GTIN in a JSON QR payload for lookup and keeps the QR brand/name separate', async () => {
    const looked: string[] = [];
    const scan = await resolveScan(
      JSON.stringify({ gtin: UPC, serial: 'SN-123', batch: 'LOT-7', part: 'PART-9', brand: 'QR Brand' }),
      deps({
        lookupBarcode: async (code) => {
          looked.push(code);
          return { ...listing, brand: 'Catalog Brand', model: 'CATALOG-9' };
        },
      })
    );
    assert.deepEqual(looked, [UPC]);
    assert.equal(scan.gtin, UPC);
    assert.equal(scan.serialNumber, 'SN-123');
    assert.equal(scan.batchLot, 'LOT-7');
    assert.equal(scan.modelNumber, 'PART-9');
    assert.equal(scan.brand, 'QR Brand');
    assert.equal(scan.name, 'Generic Storage Device');
    assert.equal(scan.specs.find((row) => row.key === 'Barcode')?.value, UPC);
  });

  it('respects manually typed fields and spec rows when a scan is applied to a form', () => {
    const base = {
      ...emptyFormValues(),
      name: 'Typed name',
      brand: 'Typed Brand',
      modelNumber: 'TYPED-MODEL',
      serialNumber: 'TYPED-SER',
      purchaseDate: '2020-01-01',
      warrantyEndDate: '2022-01-01',
      specs: [{ id: 's1', key: 'Batch / PO', value: 'TYPED-LOT' }],
    };
    const applied = applyResolvedScan(base, {
      name: 'Scan Name',
      brand: 'Scan Brand',
      modelNumber: 'SCAN-MODEL',
      serialNumber: 'SCAN-SER',
      gtin: UPC,
      batchLot: 'SCAN-LOT',
      manufactureDate: '2025-01-01',
      expiryDate: '2026-12-31',
      purchaseDate: '2024-05-05',
      warrantyMonths: 24,
      category: 'garden',
      specs: [
        { key: 'Barcode', value: UPC },
        { key: 'Batch / PO', value: 'SCAN-LOT' },
        { key: 'Manufacture date', value: '2025-01-01' },
        { key: 'Expiry', value: '2026-12-31' },
      ],
    });
    assert.equal(applied.name, 'Typed name');
    assert.equal(applied.brand, 'Typed Brand');
    assert.equal(applied.modelNumber, 'TYPED-MODEL');
    assert.equal(applied.serialNumber, 'TYPED-SER');
    assert.equal(applied.purchaseDate, '2020-01-01');
    assert.equal(applied.warrantyEndDate, '2022-01-01');
    assert.equal(applied.specs.find((row) => row.key === 'Batch / PO')?.value, 'TYPED-LOT');
    assert.equal(applied.specs.find((row) => row.key === 'Barcode')?.value, UPC);
  });
});
