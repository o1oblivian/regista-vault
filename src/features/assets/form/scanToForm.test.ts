import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  applyResolvedScan,
  LOCAL_SCAN_DEPS,
  paramsForNewItem,
  resolveScan,
  type ScanDeps,
} from '@/features/catalog/online/scanResolution';

import { buildInitialValues } from './newItemValues';

/** The whole way a scan reaches Step 1: scan -> route params -> initial form values -> the lookup that finishes later. */

const UPC = '195019541177';
const SHOE_LABEL = [
  'PROGRID OMNI 9',
  'S101835-1003',
  '9.5 USA 11 USA',
  'Saucony',
  'Originals',
  'TORTE/BLACK TORTE/NOIR',
  'PO84700637748',
].join('\n');

const listing = (title: string) => ({ id: title, title, brand: 'Saucony', model: '', categoryPath: 'Shoes' });

const online = (overrides: Partial<ScanDeps> = {}): ScanDeps => ({
  lookupBarcode: async () => null,
  fetchPage: async () => null,
  lookupCatalog: async () => null,
  searchProducts: async (query) =>
    query.toLowerCase().includes('saucony') ? [listing('Saucony Progrid Omni 9 Black'), listing('Saucony Progrid Omni 9 Mens')] : [],
  ...overrides,
});

describe('a scanned label reaching the Add item form', () => {
  it('arrives in the first form render, before any lookup: name, model, serial and the specs', async () => {
    const resolved = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    const params = paramsForNewItem(resolved, UPC, SHOE_LABEL);
    const values = buildInitialValues(params);
    assert.equal(values.name, 'Progrid Omni 9');
    assert.equal(values.modelNumber, 'S101835-1003');
    assert.equal(values.serialNumber, 'PO84700637748');
    assert.deepEqual(
      values.specs.filter((row) => row.value.trim() !== '').map((row) => row.key).sort(),
      ['Barcode', 'Batch / PO']
    );
  });

  it('is finished by the online lookup without losing or blanking anything the label gave', async () => {
    const resolved = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    const first = buildInitialValues(paramsForNewItem(resolved, UPC, SHOE_LABEL));
    const later = applyResolvedScan(first, await resolveScan(UPC, online(), SHOE_LABEL));
    assert.equal(later.brand, 'Saucony');
    assert.equal(later.name, 'Saucony Progrid Omni 9');
    assert.equal(later.modelNumber, 'S101835-1003');
    assert.equal(later.serialNumber, 'PO84700637748');
  });

  it('keeps a photo and name the catalog supplied for a known code', async () => {
    const network = online({
      lookupBarcode: async () => ({
        id: UPC,
        title: 'Saucony Originals ProGrid Omni 9 Men Sneaker',
        brand: 'Saucony',
        model: '',
        categoryPath: 'Shoes',
        imageUrl: 'https://images.example.com/omni.jpg',
      }),
    });
    const values = buildInitialValues(paramsForNewItem(await resolveScan(UPC, network, SHOE_LABEL), UPC, SHOE_LABEL));
    assert.equal(values.name, 'Saucony Originals ProGrid Omni 9 Men Sneaker');
    assert.equal(values.brand, 'Saucony');
    assert.equal(values.photoUri, 'https://images.example.com/omni.jpg');
    assert.equal(values.serialNumber, 'PO84700637748');
  });

  it('opens with a blank name when the label gave nothing and the code is unknown, which is why the screen explains it', async () => {
    const resolved = await resolveScan(UPC, LOCAL_SCAN_DEPS);
    const values = buildInitialValues(paramsForNewItem(resolved, UPC));
    assert.equal(values.name, '');
    assert.equal(values.modelNumber, '');
    assert.equal(values.serialNumber, '');
  });

  it('does not let the label problem or the label text leak into the form fields', async () => {
    const resolved = await resolveScan(UPC, LOCAL_SCAN_DEPS, SHOE_LABEL);
    const params = paramsForNewItem(resolved, UPC, SHOE_LABEL);
    // Spec rows get a random id each time, which is not what is being compared.
    const withoutIds = (values: ReturnType<typeof buildInitialValues>) => ({
      ...values,
      specs: values.specs.map(({ key, value }) => ({ key, value })),
    });
    const plain = withoutIds(buildInitialValues(params));
    const withProblem = withoutIds(buildInitialValues({ ...params, labelProblem: 'No text could be read from the label.' }));
    assert.deepEqual(withProblem, plain);
    assert.ok(!JSON.stringify(plain).includes('No text could be read'));
  });
});
