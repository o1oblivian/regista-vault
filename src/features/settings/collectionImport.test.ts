import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseCsv, toCsv } from '@/lib/csv';
import { makeAsset } from '@/test/factories';

import { buildCollectionCsv } from './collectionCsv';
import { importKey, parseCollectionCsv } from './collectionImport';

describe('parseCsv', () => {
  it('reads quoted cells, doubled quotes and line breaks inside quotes', () => {
    assert.deepEqual(parseCsv('a,"b,c","say ""hi""","one\ntwo"\r\n'), [['a', 'b,c', 'say "hi"', 'one\ntwo']]);
  });

  it('handles a BOM, LF and CRLF endings, a missing final newline and blank lines', () => {
    assert.deepEqual(parseCsv('\uFEFFa,b\nc,d\r\n\r\ne,f'), [
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
    ]);
  });

  it('keeps empty cells', () => {
    assert.deepEqual(parseCsv('a,,c\n,,\n'), [['a', '', 'c'], ['', '', '']]);
  });

  it('round-trips anything toCsv writes, including defused formulas', () => {
    const rows = [
      ['Name', 'Note'],
      ['=SUM(1)', 'plain'],
      ['has, comma', 'say "hi"'],
      ['multi\nline', '-5 degrees'],
      ['', 'x'],
    ];
    assert.deepEqual(parseCsv(toCsv(rows)), rows);
  });
});

describe('parseCollectionCsv', () => {
  it('imports back exactly what the export wrote', () => {
    const original = [
      makeAsset({
        name: 'Submariner, "Date"',
        brand: 'Rolex',
        modelNumber: '126610LN',
        category: 'watches',
        serialNumber: 'AB-123',
        purchasePrice: 12500.5,
        purchaseDate: '2025-03-04',
        warrantyEndDate: '2030-03-04',
        warrantyProvider: 'Rolex AU',
        store: 'Hardy Brothers',
        location: 'Safe',
        nextServiceDate: '2026-03-04',
      }),
      makeAsset({ name: 'Laptop', category: 'tech', serialNumber: undefined, purchasePrice: 1799 }),
    ];
    const { items, problems } = parseCollectionCsv(buildCollectionCsv(original));
    assert.deepEqual(problems, []);
    assert.equal(items.length, 2);
    assert.equal(items[0].name, 'Submariner, "Date"');
    assert.equal(items[0].category, 'watches');
    assert.equal(items[0].purchasePrice, 12500.5);
    assert.equal(items[0].serialNumber, 'AB-123');
    assert.equal(items[0].warrantyProvider, 'Rolex AU');
    assert.equal(items[0].store, 'Hardy Brothers');
    assert.equal(items[0].nextServiceDate, '2026-03-04');
    assert.equal(items[1].serialNumber, undefined);
    assert.equal(items[1].store, undefined);
  });

  it('keeps the second name through an export and import', () => {
    const { items } = parseCollectionCsv(
      buildCollectionCsv([makeAsset({ name: 'Laptop', secondName: 'Work MacBook' }), makeAsset({ name: 'Drill' })])
    );
    assert.equal(items[0].secondName, 'Work MacBook');
    assert.equal(items[1].secondName, undefined);
  });

  it('reads a spreadsheet saved by Excel, with a BOM and semicolon-free quoted cells', () => {
    const csv = '\uFEFF"Name","Category","Purchase price","Purchase date"\r\n"Camera","Tech","$1,299.00","2026-02-01"\r\n';
    const { items, problems } = parseCollectionCsv(csv);
    assert.deepEqual(problems, []);
    assert.equal(items[0].name, 'Camera');
    assert.equal(items[0].purchasePrice, 1299);
  });

  it('reports a file that is not a spreadsheet at all (such as a PDF) instead of importing nothing silently', () => {
    const { items, problems } = parseCollectionCsv('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>');
    assert.equal(items.length, 0);
    assert.match(problems[0].message, /column is missing/);
  });

  it('reports each bad row with its spreadsheet row number and still imports the good ones', () => {
    const csv = [
      'Name,Category,Purchase price,Purchase date',
      'Good,Electronics,100,2026-01-01',
      ',Electronics,100,2026-01-01',
      'Bad category,Spaceships,100,2026-01-01',
      'Bad price,Electronics,abc,2026-01-01',
      'Bad date,Electronics,100,01/02/2026',
    ].join('\n');
    const { items, problems } = parseCollectionCsv(csv);
    assert.equal(items.length, 1);
    assert.deepEqual(
      problems.map((problem) => problem.row),
      [3, 4, 5, 6]
    );
  });

  it('accepts category labels and keys in any case', () => {
    const csv = ['Name,Category,Purchase price,Purchase date', 'A,garage,1,2026-01-01', 'B,WATCHES,1,2026-01-01'].join('\n');
    const { items } = parseCollectionCsv(csv);
    assert.deepEqual(
      items.map((item) => item.category),
      ['machinery', 'watches']
    );
  });

  it('maps the older category names onto the current ones', () => {
    const csv = ['Name,Category,Purchase price,Purchase date', 'A,office,1,2026-01-01', 'B,Bags,1,2026-01-01', 'C,Tools,1,2026-01-01'].join('\n');
    assert.deepEqual(
      parseCollectionCsv(csv).items.map((item) => item.category),
      ['tech', 'bags', 'machinery']
    );
  });

  it('keeps Electronics and Accessories as their own categories, by label or key', () => {
    const csv = [
      'Name,Category,Purchase price,Purchase date',
      'A,electronics,1,2026-01-01',
      'B,Accessories,1,2026-01-01',
      'C,Electronics & Devices,1,2026-01-01',
    ].join('\n');
    assert.deepEqual(
      parseCollectionCsv(csv).items.map((item) => item.category),
      ['electronics', 'accessories', 'electronics']
    );
  });

  it('fills sensible defaults for optional columns', () => {
    const csv = ['Name,Category,Purchase price,Purchase date', 'A,electronics,1,2026-01-31'].join('\n');
    const [item] = parseCollectionCsv(csv).items;
    assert.equal(item.brand, 'Unbranded');
    assert.equal(item.location, 'Unsorted');
    assert.equal(item.currency, 'AUD');
    assert.equal(item.warrantyEndDate, '2027-01-31');
    assert.equal(item.photoUrl, '');
  });

  it('refuses a file that is not a Regista spreadsheet, and an empty one', () => {
    assert.match(parseCollectionCsv('Foo,Bar\n1,2').problems[0].message, /column is missing/);
    assert.match(parseCollectionCsv('').problems[0].message, /empty/);
  });

  it('builds the same duplicate key whatever the case or spacing', () => {
    const a = importKey({ name: ' Laptop ', serialNumber: 'sn1', purchaseDate: '2026-01-01' });
    const b = importKey({ name: 'laptop', serialNumber: 'SN1 ', purchaseDate: '2026-01-01' });
    assert.equal(a, b);
  });
});
