import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';
import { buildCollectionCsv } from '@/features/settings/collectionCsv';

import { toCsv } from './csv';

const BOM = '\uFEFF';

describe('toCsv', () => {
  it('writes CRLF rows after a BOM', () => {
    assert.equal(toCsv([['a', 'b'], ['c', 'd']]), `${BOM}a,b\r\nc,d\r\n`);
  });

  it('quotes cells containing commas, quotes or line breaks', () => {
    assert.equal(toCsv([['a,b', 'say "hi"', 'one\ntwo']]), `${BOM}"a,b","say ""hi""","one\ntwo"\r\n`);
  });

  it('leaves null and undefined empty', () => {
    assert.equal(toCsv([['x', null, undefined, 'y']]), `${BOM}x,,,y\r\n`);
  });

  it('defuses spreadsheet formulas in text', () => {
    assert.equal(toCsv([['=SUM(A1:A9)', '+1', '-2', '@cmd', 'ok']]), `${BOM}'=SUM(A1:A9),'+1,'-2,'@cmd,ok\r\n`);
  });

  it('does not touch numbers, so a negative amount stays numeric', () => {
    assert.equal(toCsv([[-5, 12.5, 0]]), `${BOM}-5,12.5,0\r\n`);
  });
});

describe('buildCollectionCsv', () => {
  it('has a header and one row per asset with numeric prices', () => {
    const csv = buildCollectionCsv([
      makeAsset({ name: 'Submariner', brand: 'Rolex', category: 'watches', purchasePrice: 12500.5, serialNumber: 'AB-1' }),
    ]);
    const [header, row] = csv.replace(BOM, '').split('\r\n');
    assert.ok(header.startsWith('Name,Brand,Model,Category,Serial number'));
    assert.ok(row.startsWith('Submariner,Rolex,'));
    assert.ok(row.includes(',12500.5,AUD,'));
    assert.ok(row.includes('AB-1'));
  });

  it('is just a header for an empty collection', () => {
    assert.equal(buildCollectionCsv([]).replace(BOM, '').trim().split('\r\n').length, 1);
  });

  it('cannot be turned into a formula by an item name', () => {
    const csv = buildCollectionCsv([makeAsset({ name: '=HYPERLINK("http://evil")' })]);
    assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"")"`));
  });
});
