import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildInitialValues } from '@/features/assets/form/newItemValues';
import { guardScan, paramsForNewItem } from '@/features/scan/scanForm';

import { guardBrand, guardSpecs } from './fieldGuards';

describe('guardBrand', () => {
  it('refuses shops and placeholders', () => {
    for (const shop of ['JB Hi-Fi', 'Harvey Norman', 'The Good Guys', 'Bunnings Warehouse', 'Amazon.com.au', 'Amazon', 'Walmart', 'eBay', 'David Jones', 'Generic', 'N/A', '']) {
      assert.equal(guardBrand(shop), undefined, shop);
    }
  });

  it('never infers a brand from generic catalog or index path words', () => {
    for (const word of ['Products', 'Collections', 'Shop', 'Category', 'Items', 'Catalog', 'Store', 'Browse', 'Search']) {
      assert.equal(guardBrand(word, { url: `https://${word.toLowerCase()}.example.com/p/1`, name: word }), undefined, word);
    }
  });

  it('cuts a shop off the end and keeps makers', () => {
    assert.equal(guardBrand('Sony | JB Hi-Fi'), 'Sony');
    for (const maker of ['Breville', 'LG', 'Apple', 'Samsung', 'IKEA', 'Amazon Basics', 'Target Darts', 'Black & Decker']) {
      assert.equal(guardBrand(maker), maker);
    }
  });

  it("takes the name of the site only when it is the maker's own", () => {
    const url = 'https://www.fancyshop.com/p/1';
    const maker = 'https://www.breville.com/p/1';
    assert.equal(guardBrand('Fancy Shop', { url, name: 'Side by Side Fridge' }), undefined);
    assert.equal(guardBrand('Breville', { url: maker, name: 'Breville Barista Express' }), 'Breville');
    assert.equal(guardBrand('Breville', { url: maker, name: 'the Barista Express', manufacturer: 'Breville' }), 'Breville');
    assert.equal(guardBrand('LG', { url, name: 'Side by Side Fridge' }), 'LG');
  });
});

it('guardSpecs keeps clear ratings and other rows, and drops the rest', () => {
  assert.deepEqual(
    guardSpecs([
      { key: 'Voltage', value: '240V' },
      { key: 'Power (W)', value: '1850-2200' },
      { key: 'Energy rating', value: 'see label' },
      { key: 'Capacity (L)', value: '450' },
      { key: 'Colour', value: 'Black' },
    ]),
    [
      { key: 'Voltage', value: '240 V' },
      { key: 'Capacity (L)', value: '450' },
      { key: 'Colour', value: 'Black' },
    ]
  );
});

describe('guardScan', () => {
  it('keeps a serial that only the code carried as a label code', () => {
    const scan = guardScan({ serialNumber: 'R13X3099F3A4', specs: [] }, '');
    assert.equal(scan.serialNumber, undefined);
    assert.deepEqual(scan.specs, [{ key: 'Label code', value: 'R13X3099F3A4' }]);
  });

  it('takes a serial labelled on the printed label, and drops one from a web page', () => {
    assert.equal(guardScan({ specs: [] }, '', 'Serial No: R13X3099F3A4').serialNumber, 'R13X3099F3A4');
    const page = guardScan({ serialNumber: 'PAGE12345', specs: [] }, 'https://shop.com/p');
    assert.equal(page.serialNumber, undefined);
    assert.deepEqual(page.specs, []);
  });

  it('a shop brand never reaches the form', () => {
    const params = paramsForNewItem({ name: 'Kettle', brand: 'Kmart', specs: [] }, '9300000000000');
    assert.equal(params.brand, undefined);
    assert.equal(buildInitialValues({ name: 'Kettle', brand: 'Harvey Norman' }).brand, '');
  });
});
