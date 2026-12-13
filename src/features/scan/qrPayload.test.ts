import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { domainLabel, qrFormParams, qrHasIdentity, withQrDisplayName } from './qrDisplay';
import { ocrLabelIsUseful, parseQrAssetPayload } from './qrPayload';

describe('parseQrAssetPayload', () => {
  it('reads a JSON object, including common aliases', () => {
    const payload = parseQrAssetPayload(
      JSON.stringify({
        title: 'Hilti TE 70',
        manufacturer: 'Hilti',
        modelNumber: 'TE 70-ATC',
        sn: 'FT-1',
        purchaseDate: '2026-09-02',
        warrantyMonths: 24,
        notes: 'Site tool',
        url: 'https://hilti.example/te70',
      })
    );
    assert.deepEqual(payload, {
      name: 'Hilti TE 70',
      brand: 'Hilti',
      model: 'TE 70-ATC',
      serialNumber: 'FT-1',
      purchaseDate: '2026-09-02',
      warrantyMonths: 24,
      notes: 'Site tool',
      sourceUrl: 'https://hilti.example/te70',
    });
  });

  it('reads labelled lines such as Model and S/N', () => {
    const payload = parseQrAssetPayload(
      ['Brand: Festool', 'Model: TS 55', 'S/N: FT-TS55-1', 'Purchase date: 30/10/2025', 'Warranty: 2 years', 'Notes: Plunge saw'].join('\n')
    );
    assert.equal(payload.brand, 'Festool');
    assert.equal(payload.model, 'TS 55');
    assert.equal(payload.serialNumber, 'FT-TS55-1');
    assert.equal(payload.purchaseDate, '2025-10-30');
    assert.equal(payload.warrantyMonths, 24);
    assert.equal(payload.notes, 'Plunge saw');
  });

  it('reads query params and keeps the page as the source', () => {
    const payload = parseQrAssetPayload('https://register.example/go?brand=Ninja&model=DB351&serial=R13&name=BlendBoss');
    assert.equal(payload.sourceUrl, 'https://register.example/go?brand=Ninja&model=DB351&serial=R13&name=BlendBoss');
    assert.equal(payload.brand, 'Ninja');
    assert.equal(payload.model, 'DB351');
    assert.equal(payload.serialNumber, 'R13');
    assert.equal(payload.name, 'BlendBoss');
    assert.equal(qrHasIdentity(payload), true);
  });

  it('keeps a bare link as a source and a short sentence as the name', () => {
    const link = parseQrAssetPayload('https://example.com/manual');
    assert.deepEqual(link, { sourceUrl: 'https://example.com/manual' });
    assert.equal(qrHasIdentity(link), false);
    assert.deepEqual(parseQrAssetPayload('Ninja BlendBoss'), { name: 'Ninja BlendBoss' });
  });

  it('does not invent a name from a barcode, a blank read, or a date that is not a date', () => {
    assert.deepEqual(parseQrAssetPayload('  '), {});
    assert.deepEqual(parseQrAssetPayload('0194252098431'), {});
    assert.equal(parseQrAssetPayload('Purchase date: someday\nModel: TS 55').purchaseDate, undefined);
    assert.equal(parseQrAssetPayload('WIFI:S:home;T:WPA;P:secret;;').name, undefined);
  });

  it('keeps labelled specs and setup steps, and ignores a tracking parameter', () => {
    const lines = parseQrAssetPayload(['Model: TS 55', 'S/N: FT-1', 'Weight: 4.5 kg', 'Setup: Fit the rail'].join('\n'));
    assert.equal(lines.model, 'TS 55');
    assert.deepEqual(lines.specs, [{ key: 'Weight', value: '4.5 kg' }]);
    assert.deepEqual(lines.setupSteps, ['Fit the rail']);

    const link = parseQrAssetPayload('https://register.example/go?model=TS55&utm_source=qr&Colour=Blue');
    assert.equal(link.model, 'TS55');
    assert.deepEqual(link.specs, [{ key: 'Colour', value: 'Blue' }]);
  });

  it('maps short registration params and trims punctuation instead of using the query as a name', () => {
    const link = parseQrAssetPayload('https://www.ninjakitchen.com/register?m=,DB351,&s=%20R13&utm_source=qr');
    assert.equal(link.model, 'DB351');
    assert.equal(link.serialNumber, 'R13');
    assert.equal(link.name, undefined);
    assert.equal(link.specs, undefined);
    assert.match(link.sourceUrl ?? '', /^https:\/\/www\.ninjakitchen\.com\/register/);

    assert.equal(parseQrAssetPayload('  "Ninja BlendBoss"  ').name, 'Ninja BlendBoss');
    const query = parseQrAssetPayload('?m=DB351&s=R13');
    assert.equal(query.model, 'DB351');
    assert.equal(query.serialNumber, 'R13');
    assert.equal(query.name, undefined);
  });

  it('reads a model code, a short registration URL, a price and a rating plate', () => {
    assert.deepEqual(parseQrAssetPayload('DB351SDANZ'), { model: 'DB351SDANZ' });
    const url = parseQrAssetPayload('https://www.registryourninja.com/?m=DB351SDANZ&s=R13X3099F3A4');
    assert.equal(url.model, 'DB351SDANZ');
    assert.equal(url.serialNumber, 'R13X3099F3A4');
    assert.equal(url.name, undefined);

    const plate = parseQrAssetPayload('Model DB351SDANZ\nSN: R13X3099F3A4\n220-240V~ 50-60Hz 90W\nPrice: $199');
    assert.equal(plate.model, 'DB351SDANZ');
    assert.equal(plate.serialNumber, 'R13X3099F3A4');
    assert.equal(plate.price, '199');
    assert.equal(plate.specs?.[0]?.key, 'Power');
    assert.equal(ocrLabelIsUseful('Model DB351SDANZ\nSN: R13X3099F3A4'), true);
    assert.equal(ocrLabelIsUseful('the kitchen looks bright'), false);
  });

  it('fills a blank name from the QR so the form is not empty', () => {
    assert.equal(domainLabel('https://www.saucony.com/en/omni-9'), 'Saucony');
    const named = withQrDisplayName('https://www.saucony.com/en/omni-9', { name: undefined, brand: undefined, modelNumber: undefined, serialNumber: undefined });
    assert.equal(named.name, undefined);
    assert.equal(named.brand, 'Saucony');
    const slug = withQrDisplayName('https://saucony.com.au/Vmdmx', { name: undefined, brand: undefined, modelNumber: undefined, serialNumber: undefined });
    assert.equal(slug.name, undefined);
    assert.equal(slug.brand, 'Saucony');
    assert.notEqual(slug.brand, 'Vmdmx');
    const plate = withQrDisplayName('Model: DB351SDANZ\nS/N: R13X3099F3A4\nBrand: Ninja', {
      name: undefined,
      brand: undefined,
      modelNumber: undefined,
      serialNumber: undefined,
    });
    assert.equal(plate.brand, 'Ninja');
    assert.equal(plate.modelNumber, 'DB351SDANZ');
    assert.equal(plate.serialNumber, 'R13X3099F3A4');
    assert.equal(plate.name, 'Ninja DB351SDANZ');
    const kept = withQrDisplayName('https://example.com/x', { name: 'Ninja BlendBoss', brand: 'Ninja', modelNumber: 'DB351SDANZ', serialNumber: undefined });
    assert.equal(kept.name, 'Ninja BlendBoss');
  });

  it('maps the payload onto the manual form params', () => {
    assert.deepEqual(qrFormParams(parseQrAssetPayload('Model: DB351\nS/N: R13')), {
      modelNumber: 'DB351',
      serialNumber: 'R13',
    });
  });
});
