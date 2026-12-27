import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ASSET_CATEGORIES } from '@/types/asset';

import {
  CATEGORY_FIELDS,
  categoryFieldsFor,
  looksCellular,
  mergeSpecRows,
  otherSpecRows,
  sameKey,
  specValue,
  withSpecValue,
} from './categoryFields';

interface Row {
  id: string;
  key: string;
  value: string;
}
let counter = 0;
const row = (key = '', value = ''): Row => ({ id: `r${(counter += 1)}`, key, value });
const makeRow = (key: string, value: string): Row => row(key, value);

describe('category fields', () => {
  it('gives every category its own fields, none twice', () => {
    for (const category of ASSET_CATEGORIES) {
      const keys = CATEGORY_FIELDS[category].map((field) => field.key);
      assert.ok(keys.length > 0, `${category} has no fields`);
      assert.equal(new Set(keys.map((key) => key.toLowerCase())).size, keys.length, `${category} repeats a field`);
      for (const field of CATEGORY_FIELDS[category]) assert.ok(field.label.trim().length > 0, `${category}: ${field.key} has no label`);
    }
  });

  it('puts IMEI on electronics and telecom, a size on footwear, a frame number on bikes, and a VIN on vehicles', () => {
    const keys = (category: (typeof ASSET_CATEGORIES)[number]) => CATEGORY_FIELDS[category].map((field) => field.key);
    assert.ok(keys('electronics').includes('IMEI'));
    assert.ok(keys('telecom').includes('IMEI'));
    assert.ok(keys('footwear').includes('Size'));
    assert.ok(keys('mobility').includes('Frame number'));
    assert.ok(keys('vehicles').includes('VIN'));
    assert.ok(!keys('footwear').includes('IMEI'));
  });

  it('keeps the keys the label reader writes, so a scan fills a field the form shows', () => {
    const everyKey = new Set(ASSET_CATEGORIES.flatMap((category) => CATEGORY_FIELDS[category].map((field) => field.key)));
    for (const key of ['IMEI', 'MAC address', 'Size', 'Colour', 'Storage', 'Voltage', 'Power (W)', 'Manufacture date', 'Batch / PO', 'VIN']) {
      assert.ok(everyKey.has(key), `no category has ${key}`);
    }
  });

  it('adds what a registered type asks for, without repeating a field the category has', () => {
    const keys = categoryFieldsFor('electronics', 'phone').map((field) => field.key);
    assert.equal(keys.filter((key) => sameKey(key, 'IMEI')).length, 1);
    assert.deepEqual(categoryFieldsFor('', 'phone'), []);
  });

  it('shows the category fields for an item with no registered type', () => {
    assert.deepEqual(
      categoryFieldsFor('footwear').map((field) => field.key),
      CATEGORY_FIELDS.footwear.map((field) => field.key)
    );
  });

  it('does not show Petrol or power-tool battery examples without matching item text or specs', () => {
    const placeholder = (category: (typeof ASSET_CATEGORIES)[number], key: string, ...text: string[]) =>
      categoryFieldsFor(category, '', text).find((field) => sameKey(field.key, key))?.placeholder;

    assert.equal(placeholder('garden', 'Fuel', 'Lawn mower'), undefined);
    assert.equal(placeholder('garden', 'Fuel', 'Cordless mower'), undefined);
    assert.equal(placeholder('garden', 'Fuel', 'Electric robotic mower'), undefined);
    assert.equal(placeholder('garden', 'Fuel', 'Battery mower'), undefined);
    assert.equal(placeholder('garden', 'Fuel', 'Li-ion mower'), undefined);
    assert.equal(placeholder('garden', 'Fuel', 'Petrol lawn mower'), 'Petrol');

    assert.equal(placeholder('machinery', 'Battery', 'Hybrid inverter 10kW'), undefined);
    assert.equal(placeholder('appliances', 'Battery', 'Fridge freezer'), undefined);
    assert.equal(placeholder('machinery', 'Battery', 'Cordless drill 18V 5Ah'), '18 V / 5 Ah');
  });
});

describe('cellular IMEI', () => {
  it('treats a phone type, a phone title, and a scan with an IMEI as cellular', () => {
    assert.equal(looksCellular('phone', 'Anything'), true);
    assert.equal(looksCellular('biz-phone', ''), true);
    assert.equal(looksCellular('', 'iPhone 16 Pro'), true);
    assert.equal(looksCellular('', 'Samsung Galaxy phone'), true);
    assert.equal(looksCellular('', 'Galaxy 26 ultra'), true);
    assert.equal(looksCellular('', 'Google Pixel 9 Pro'), true);
    assert.equal(looksCellular('', 'Samsung Galaxy S24 Ultra'), true);
    assert.equal(looksCellular('', 'Laptop', 'IMEI 490154203237518'), true);
  });

  it('leaves laptops, cameras, appliances and phone cases without an IMEI prompt', () => {
    assert.equal(looksCellular('laptop', 'MacBook Pro'), false);
    assert.equal(looksCellular('camera', 'Sony A7'), false);
    assert.equal(looksCellular('', 'Breville espresso'), false);
    assert.equal(looksCellular('', 'iPhone case'), false);
    assert.equal(looksCellular('tablet', 'iPad'), false);
    assert.equal(looksCellular('', 'Samsung Galaxy Buds'), false);
    assert.equal(looksCellular('', 'Pixel Buds Pro'), false);
    assert.equal(looksCellular('', 'Pixel Tablet'), false);
    assert.equal(looksCellular('', 'Galaxy Watch6'), false);
  });

  it('adds both IMEI rows when a phone is filed outside Phones & Devices', () => {
    const keys = categoryFieldsFor('tech', '', ['Galaxy 26 ultra']).map((field) => field.key);
    assert.ok(keys.includes('IMEI'));
    assert.ok(keys.includes('IMEI 2'));
    assert.equal(categoryFieldsFor('tech', '', ['MacBook Pro']).some((field) => field.key === 'IMEI'), false);
  });
});

describe('IMEI field', () => {
  const imei = CATEGORY_FIELDS.electronics.find((field) => field.key === 'IMEI')!;

  it('has no complaint while empty or valid', () => {
    assert.equal(imei.hint?.(''), undefined);
    assert.equal(imei.hint?.('490154203237518'), undefined);
    assert.equal(imei.hint?.('49 015420 323751 8'), undefined);
  });

  it('says what is wrong with a short number and with one that fails its check', () => {
    assert.match(imei.hint?.('4901542') ?? '', /15 digits/);
    assert.match(imei.hint?.('490154203237519') ?? '', /check digit/);
  });

  it('tidies spaces away when the person leaves the field', () => {
    assert.equal(imei.normalize?.('49 015420 323751 8'), '490154203237518');
  });
});

describe('spec rows', () => {
  it('matches keys without regard to case, spacing or punctuation', () => {
    assert.equal(sameKey('IMEI', ' imei '), true);
    assert.equal(sameKey('MAC address', 'mac-address'), true);
    assert.equal(sameKey('Size', 'Colour'), false);
    assert.equal(sameKey('', ''), false);
  });

  it('reads a value, or an empty string', () => {
    const rows = [row('imei', '4901'), row('Colour', 'Black')];
    assert.equal(specValue(rows, 'IMEI'), '4901');
    assert.equal(specValue(rows, 'Storage'), '');
  });

  it('updates a row in place, keeping its id', () => {
    const rows = [row('IMEI', '1'), row('Colour', 'Black')];
    const next = withSpecValue(rows, 'IMEI', '2', makeRow);
    assert.equal(next.length, 2);
    assert.equal(next[0]?.id, rows[0]?.id);
    assert.equal(next[0]?.value, '2');
  });

  it('puts a new value in the empty row the form starts with, instead of adding a second', () => {
    const blank = row();
    const next = withSpecValue([blank], 'IMEI', '4901', makeRow);
    assert.equal(next.length, 1);
    assert.equal(next[0]?.key, 'IMEI');
    assert.equal(next[0]?.value, '4901');
  });

  it('adds a row when none is blank, and adds nothing for an empty value', () => {
    const rows = [row('Colour', 'Black')];
    assert.equal(withSpecValue(rows, 'Storage', '256 GB', makeRow).length, 2);
    assert.equal(withSpecValue(rows, 'Storage', '  ', makeRow).length, 1);
  });

  it('splits the rows into the category fields and the rest, and joins them back without losing any', () => {
    const fields = CATEGORY_FIELDS.electronics;
    const rows = [row('IMEI', '4901'), row('Warranty region', 'AU'), row('Colour', 'Black'), row('Notes', 'x')];
    const others = otherSpecRows(rows, fields);
    assert.deepEqual(others.map((entry) => entry.key), ['Warranty region', 'Notes']);
    const edited = [...others, row('Extra', 'y')];
    const merged = mergeSpecRows(rows, fields, edited);
    assert.deepEqual(merged.map((entry) => entry.key).sort(), ['Colour', 'Extra', 'IMEI', 'Notes', 'Warranty region'].sort());
  });

  it('keeps a value typed under another category when the category changes', () => {
    const rows = [row('Size', 'US 10')];
    assert.deepEqual(otherSpecRows(rows, CATEGORY_FIELDS.electronics).map((entry) => entry.value), ['US 10']);
  });
});
