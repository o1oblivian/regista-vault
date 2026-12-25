import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';

import { applyResolvedScan, paramsForNewItem } from './scanForm';
import { LOCAL_SCAN_DEPS, resolveScan } from './scanResolution';
import { type ScanDeps } from './scanTypes';

/** What an OCR pass returns for the end of a running-shoe box. */
const SHOE_LABEL = [
  'PROGRID OMNI 9',
  'S101835-1003',
  '9.5 USA 11 USA',
  'MEN/HOMMES WOMEN/FEMMES',
  'Saucony',
  'Originals',
  'TORTE/BLACK TORTE/NOIR',
  'MEDIUM/MOYEN',
  'PO84700637748',
].join('\n');

const UPC = '195019541177';

const listing = (title: string, brand = 'Saucony'): OnlineProduct => ({
  id: title,
  title,
  brand,
  model: '',
  categoryPath: 'Apparel & Accessories > Shoes',
});

function deps(overrides: Partial<ScanDeps> = {}): ScanDeps & { barcodes: string[]; searches: string[] } {
  const barcodes: string[] = [];
  const searches: string[] = [];
  return {
    barcodes,
    searches,
    lookupBarcode: async (code) => {
      barcodes.push(code);
      return null;
    },
    fetchPage: async () => null,
    lookupCatalog: async () => null,
    searchProducts: async (query) => {
      searches.push(query);
      return [];
    },
    ...overrides,
  };
}

describe('resolveScan with a printed label', () => {
  it('fills brand, name, model and batch from the label when the catalogs do not know the code', async () => {
    const network = deps({
      searchProducts: async () => [listing('Saucony Originals ProGrid Omni 9 Sneaker'), listing('Saucony Progrid Omni 9 Mens')],
    });
    const scan = await resolveScan(UPC, network, SHOE_LABEL);
    assert.deepEqual(network.barcodes, [UPC]);
    assert.equal(scan.brand, 'Saucony');
    assert.equal(scan.name, 'Saucony Progrid Omni 9');
    assert.equal(scan.modelNumber, 'S101835-1003');
    assert.equal(scan.serialNumber, 'PO84700637748', 'a batch fills the slot only because there is no serial');
    const keys = scan.specs.map((row) => row.key);
    assert.ok(keys.includes('Barcode') && keys.includes('Batch / PO'), keys.join(', '));
    assert.equal(scan.specs.find((row) => row.key === 'Batch / PO')?.value, 'PO84700637748');
  });

  it('still fills the name, model and batch with no brand when no search can vouch for the logo', async () => {
    const scan = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    assert.equal(scan.brand, undefined);
    assert.equal(scan.name, 'Progrid Omni 9');
    assert.equal(scan.modelNumber, 'S101835-1003');
    assert.equal(scan.serialNumber, 'PO84700637748');
  });

  it('does not invent a brand that the listings do not agree on', async () => {
    const network = deps({ searchProducts: async () => [listing('Wool Sock 3 Pack', 'Acme'), listing('Running Shoe Insole', 'Acme')] });
    const scan = await resolveScan(UPC, network, SHOE_LABEL);
    assert.equal(scan.brand, undefined);
    assert.equal(scan.name, 'Progrid Omni 9');
  });

  it('keeps the catalog name and photo for a known code, and the label for the model and batch', async () => {
    const network = deps({
      lookupBarcode: async () => ({
        id: UPC,
        title: 'Saucony Originals ProGrid Omni 9 Men Sneaker',
        brand: 'Saucony',
        model: 'S70000',
        categoryPath: 'Apparel & Accessories > Shoes',
        imageUrl: 'https://images.example.com/omni.jpg',
      }),
    });
    const scan = await resolveScan(UPC, network, SHOE_LABEL);
    assert.equal(scan.name, 'Saucony Originals ProGrid Omni 9 Men Sneaker');
    assert.equal(scan.brand, 'Saucony');
    assert.equal(scan.photo, 'https://images.example.com/omni.jpg');
    assert.equal(scan.modelNumber, 'S101835-1003', 'the label names this unit; the catalog model names the product line');
    assert.equal(scan.serialNumber, 'PO84700637748');
  });

  it('prefers a real serial to a batch, and keeps the batch as a spec', async () => {
    const scan = await resolveScan(
      '',
      LOCAL_SCAN_DEPS,
      'Brand: Makita\nModel DHP486Z\nS/N: 98A7Z31B\nPO#4700637748'
    );
    assert.equal(scan.brand, 'Makita');
    assert.equal(scan.modelNumber, 'DHP486Z');
    assert.equal(scan.serialNumber, '98A7Z31B');
    assert.equal(scan.specs.find((row) => row.key === 'Batch / PO')?.value, 'PO#4700637748');
  });

  it('opens from a label alone, with no barcode lookup', async () => {
    const network = deps({
      searchProducts: async () => [listing('Saucony Progrid Omni 9'), listing('Saucony ProGrid Omni 9 Black')],
    });
    const scan = await resolveScan('', network, SHOE_LABEL);
    assert.deepEqual(network.barcodes, []);
    assert.equal(scan.modelNumber, 'S101835-1003');
    assert.equal(scan.brand, 'Saucony');
    assert.equal(scan.serialNumber, 'PO84700637748');
    assert.ok(!scan.specs.some((row) => row.key === 'Barcode'));
  });

  it('is unchanged by a blank or unreadable label', async () => {
    const without = await resolveScan(UPC, LOCAL_SCAN_DEPS);
    for (const label of [undefined, '', '   \n', 'the quick brown fox']) {
      const scan = await resolveScan(UPC, LOCAL_SCAN_DEPS, label);
      assert.deepEqual(scan, without, JSON.stringify(label));
    }
  });

  it('puts the batch in the serial field and never the barcode, and keeps the name whole', async () => {
    const scan = await resolveScan(
      UPC,
      LOCAL_SCAN_DEPS,
      'PROGRID OMNI 9 S\n101835-1003\nSaucony\nPO\n84700637748'
    );
    assert.equal(scan.name, 'Progrid Omni 9');
    assert.equal(scan.modelNumber, 'S101835-1003');
    assert.equal(scan.serialNumber, 'PO84700637748');
    assert.notEqual(scan.serialNumber, UPC);
    assert.equal(scan.specs.find((row) => row.key === 'Barcode')?.value, UPC);
  });

  it('replaces a barcode that was sitting in the serial field with the batch', async () => {
    const scan = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    const corrected = applyResolvedScan(
      { ...emptyFormValues(), serialNumber: UPC, category: '', location: '' },
      scan
    );
    assert.equal(corrected.serialNumber, 'PO84700637748');
  });

  it('survives a search that fails', async () => {
    const network = deps({
      searchProducts: async () => {
        throw new Error('offline');
      },
    });
    const scan = await resolveScan(UPC, network, SHOE_LABEL);
    assert.equal(scan.modelNumber, 'S101835-1003');
    assert.equal(scan.name, 'Progrid Omni 9');
  });
});

describe('applying a label scan to the form', () => {
  it('opens with the label, then lets the catalog name replace the label-only name', async () => {
    const early = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    const opened = applyResolvedScan({ ...emptyFormValues(), category: '', location: '' }, early);
    assert.equal(opened.name, 'Progrid Omni 9');
    assert.equal(opened.modelNumber, 'S101835-1003');
    assert.equal(opened.serialNumber, 'PO84700637748');

    const network = deps({
      lookupBarcode: async () => ({
        id: UPC,
        title: 'Saucony Originals ProGrid Omni 9 Men Sneaker',
        brand: 'Saucony',
        model: '',
        categoryPath: 'Apparel & Accessories > Shoes',
      }),
    });
    const late = applyResolvedScan(opened, await resolveScan(UPC, network, SHOE_LABEL));
    assert.equal(late.name, 'Saucony Originals ProGrid Omni 9 Men Sneaker');
    assert.equal(late.brand, 'Saucony');
    assert.equal(late.modelNumber, 'S101835-1003');
    assert.equal(late.serialNumber, 'PO84700637748');
  });

  it('keeps a name the person typed', async () => {
    const scan = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    const typed = applyResolvedScan({ ...emptyFormValues(), name: 'My trainers', category: '', location: '' }, scan);
    assert.equal(typed.name, 'My trainers');
    assert.equal(typed.modelNumber, 'S101835-1003');
  });
});

describe('paramsForNewItem', () => {
  it('carries the code and the label so the form can finish the lookup', async () => {
    const scan = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    const params = paramsForNewItem(scan, UPC, SHOE_LABEL);
    assert.equal(params.scanSource, UPC);
    assert.equal(params.labelText, SHOE_LABEL);
    assert.equal(params.modelNumber, 'S101835-1003');
    assert.equal(params.serialNumber, undefined);
    assert.match(params.specsJson ?? '', /PO84700637748/);
    assert.equal(params.name, 'Progrid Omni 9');
  });

  it('leaves the label out when there is none, and bounds one that is long', async () => {
    const scan = await resolveScan(UPC, LOCAL_SCAN_DEPS);
    assert.equal('labelText' in paramsForNewItem(scan, UPC), false);
    assert.equal('labelText' in paramsForNewItem(scan, UPC, '  \n'), false);
    assert.ok((paramsForNewItem(scan, UPC, 'x'.repeat(9000)).labelText ?? '').length <= 1500);
  });
});
