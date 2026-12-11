import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';

import { applyExtraction, fieldLabels } from './applyExtraction';
import { findLabelFacts } from './labelFacts';
import { findModel, findSerial, parseDocumentText } from './parseDocumentText';

const facts = (text: string) => Object.fromEntries(findLabelFacts(text).map((fact) => [fact.key, fact.value]));

describe('findLabelFacts: phones and devices', () => {
  const PHONE_BOX = ['Apple iPhone 16 Pro Max', 'Model A3295', 'IMEI 49 015420 323751 8', 'IMEI 2 35 693803 564380 9', 'S/N F2LXK1V9QH', '256GB', 'Colour: Natural Titanium'].join('\n');

  it('reads both IMEIs, the storage and the colour from a phone box', () => {
    assert.deepEqual(facts(PHONE_BOX), {
      IMEI: '490154203237518',
      'IMEI 2': '356938035643809',
      Colour: 'Natural Titanium',
      Storage: '256 GB',
    });
  });

  it('keeps a labelled IMEI that fails its check digit, so the form can point at it', () => {
    assert.equal(facts('IMEI: 490154203237519').IMEI, '490154203237519');
  });

  it('keeps an unlabelled 15-digit number only when it passes the IMEI check', () => {
    assert.equal(facts('Made in China 490154203237518').IMEI, '490154203237518');
    assert.equal(facts('Made in China 490154203237519').IMEI, undefined);
  });

  it('takes the IMEI from the line below a bare IMEI heading', () => {
    assert.equal(facts('IMEI\n490154203237518').IMEI, '490154203237518');
  });

  it('does not join digits across two lines into an IMEI', () => {
    assert.equal(facts('4901542\n03237518').IMEI, undefined);
  });

  it('reads a MAC address in any common notation', () => {
    assert.equal(facts('WAN MAC: a4-83-e7-12-34-56')['MAC address'], 'A4:83:E7:12:34:56');
  });

  it('tells memory from storage on one line', () => {
    assert.deepEqual(facts('MacBook Pro 16GB RAM 512GB SSD'), { Memory: '16 GB', Storage: '512 GB' });
    assert.deepEqual(facts('Memory: 8GB\nStorage 1TB'), { Memory: '8 GB', Storage: '1 TB' });
  });

  it('leaves out a small capacity that could be anything', () => {
    assert.deepEqual(facts('Includes 16GB card'), {});
  });
});

describe('findLabelFacts: sizes, colours and ratings', () => {
  it('reads a shoe size chart into one value', () => {
    assert.equal(facts('SIZE\nUS 10 UK 9 EUR 44 CM 28')['Size'], 'US 10 / UK 9 / EUR 44 / CM 28');
  });

  it('reads a single stated size, in letters or numbers, with its unit', () => {
    assert.equal(facts('Size: XL').Size, 'XL');
    assert.equal(facts('Size: 100 ml').Size, '100 ml');
    assert.equal(facts('Size: 10').Size, '10');
  });

  it('does not take a code or a year for a size', () => {
    assert.equal(facts('AU 4710 batch').Size, undefined);
    assert.equal(facts('US 2026').Size, undefined);
    assert.equal(facts('Made in US 4').Size, undefined);
  });

  it('reads a colour up to the next label on the same row', () => {
    assert.equal(facts('COLOR: Black/White SIZE: 10').Colour, 'Black/White');
    assert.equal(facts('Colourway: navy blue').Colour, 'Navy Blue');
  });

  it('reads mains voltage and power from a rating plate', () => {
    const plate = facts('Model: BES870\n220-240V~ 50/60Hz 1600W');
    assert.equal(plate.Voltage, '220-240 V');
    assert.equal(plate['Power (W)'], '1600');
  });

  it('does not take a charger output or a model code for a mains rating', () => {
    assert.equal(facts('Output: 12V 2A 24W').Voltage, undefined);
    assert.equal(facts('USB 5V 2A').Voltage, undefined);
    assert.equal(facts('RTX3060W')['Power (W)'], undefined);
  });

  it('reads the manufacture date in the shapes labels use', () => {
    assert.equal(facts('MFG 03/2024')['Manufacture date'], '03/2024');
    assert.equal(facts('Manufactured: March 2024')['Manufacture date'], 'March 2024');
    assert.equal(facts('Date of manufacture 2024-03-15')['Manufacture date'], '2024-03-15');
    assert.equal(facts('MFD: 15.03.2024')['Manufacture date'], '15.03.2024');
  });

  it('reads a VIN, and not a 17-character code with an I, O or Q', () => {
    assert.equal(facts('VIN: 1hgcm82633a004352').VIN, '1HGCM82633A004352');
    assert.equal(facts('VIN: 1HGCM82633A00435O').VIN, undefined);
  });

  it('finds nothing in text with no details, and never throws on odd input', () => {
    assert.deepEqual(findLabelFacts(''), []);
    assert.deepEqual(findLabelFacts('   \n  '), []);
    assert.deepEqual(findLabelFacts('Saucony Progrid Omni 9\nS101835-1003'), []);
  });
});

describe('serial and model next to their keyword', () => {
  it('prefers the labelled serial over an IMEI, wherever each appears', () => {
    assert.equal(findSerial('IMEI 490154203237518\nS/N F2LXK1V9QH'), 'F2LXK1V9QH');
    assert.equal(findSerial('S/N F2LXK1V9QH\nIMEI 490154203237518'), 'F2LXK1V9QH');
  });

  it('falls back to the IMEI when the label has no serial, spaced or not', () => {
    assert.equal(findSerial('IMEI 490154203237518'), '490154203237518');
    assert.equal(findSerial('IMEI 49 015420 323751 8'), '490154203237518');
  });

  it('takes a serial from the line below its keyword', () => {
    assert.equal(findSerial('SERIAL NO.\nF2LXK1V9QH'), 'F2LXK1V9QH');
    assert.equal(findSerial('Serial Number:\nC02ZK3M3MD6T'), 'C02ZK3M3MD6T');
  });

  it('does not take the next heading for a serial', () => {
    assert.equal(findSerial('SERIAL NO.\nModel: A3295'), undefined);
    assert.equal(findSerial('SERIAL NO.\nMADE IN CHINA'), undefined);
  });

  it('takes a model from the line below its keyword', () => {
    assert.equal(findModel('MODEL NO.\nBES870'), 'BES870');
    assert.equal(findModel('MODEL\nSerial'), undefined);
  });
});

describe('label facts reach the form', () => {
  const text = ['Model A3295', 'IMEI 490154203237518', 'S/N F2LXK1V9QH', 'Colour: Natural Titanium'].join('\n');

  it('parseDocumentText returns them for a label and not for a receipt', () => {
    assert.deepEqual(parseDocumentText(text, 'label', { today: '2026-12-11' }).facts?.map((fact) => fact.key), ['IMEI', 'Colour']);
    assert.equal(parseDocumentText(text, 'receipt', { today: '2026-12-11' }).facts, undefined);
  });

  it('fills empty detail rows and leaves a value the person typed', () => {
    const values = emptyFormValues();
    const typed = { ...values, specs: [{ id: 'a', key: 'Colour', value: 'Black' }] };
    const found = parseDocumentText(text, 'label', { today: '2026-12-11' });
    const applied = applyExtraction(typed, found, { today: '2026-12-11' });
    const rows = applied.patch.specs ?? [];
    assert.equal(rows.find((row) => row.key === 'IMEI')?.value, '490154203237518');
    assert.equal(rows.find((row) => row.key === 'Colour')?.value, 'Black', 'a typed colour stays');
    assert.equal(applied.patch.serialNumber, 'F2LXK1V9QH');
    assert.deepEqual(applied.undo.specs, typed.specs, 'one tap puts the rows back');
    assert.ok(applied.filled.includes('IMEI'));
  });

  it('names the details it found for places that carry them on', () => {
    const found = parseDocumentText(text, 'label', { today: '2026-12-11' });
    assert.ok(fieldLabels(found).includes('IMEI'));
    assert.ok(fieldLabels(found).includes('colour'));
  });
});
