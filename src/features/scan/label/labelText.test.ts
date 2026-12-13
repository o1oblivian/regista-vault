import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { labelCodeCandidates } from './codes';
import { labelHasIdentity, numberForPlate, parseLabelText } from './labelText';
import { trimLabelText } from './lines';
import { brandFromListings, brandFromSearch, listingAgreesWithLabel } from './listings';

/** The text an OCR pass returns for a running-shoe box label, in three plausible reading orders. */
const SHOE_LABEL_A = [
  'PROGRID OMNI 9',
  'S101835-1003',
  '9.5',
  'USA',
  '11',
  'USA',
  'MEN/',
  'WOMEN/',
  'HOMMES',
  'FEMMES',
  'Saucony',
  'Originals',
  'TORTE/BLACK',
  'TORTE/NOIR',
  'MEDIUM/MOYEN',
  'UK 8.5',
  'EUR 43',
  'CM 27.5',
  'PO84700637748',
].join('\n');

const SHOE_LABEL_B = [
  'S101835-1003',
  '9.5 USA 11 USA',
  'MEN/HOMMES WOMEN/FEMMES',
  'Saucony Originals',
  'PROGRID OMNI 9',
  'TORTE/BLACK TORTE/NOIR',
  'MEDIUM/MOYEN',
  'PO#4700637748',
].join('\n');

describe('parseLabelText on a shoe-box label', () => {
  it('reads the style number, the batch and the product name', () => {
    for (const text of [SHOE_LABEL_A, SHOE_LABEL_B]) {
      const reading = parseLabelText(text);
      assert.equal(reading.modelNumber, 'S101835-1003');
      assert.equal(reading.name, 'Progrid Omni 9');
      assert.equal(reading.serialNumber, undefined, 'a purchase order is not a serial');
      assert.equal(reading.brand, undefined, 'a logo word is only a candidate');
    }
    assert.equal(parseLabelText(SHOE_LABEL_A).batch, 'PO84700637748');
    assert.equal(parseLabelText(SHOE_LABEL_B).batch, 'PO#4700637748');
  });

  it('offers the logo as a brand candidate and leaves size and colour words out', () => {
    const candidates = parseLabelText(SHOE_LABEL_A).brandCandidates;
    assert.ok(candidates.includes('Saucony'), candidates.join(', '));
    assert.ok(!candidates.some((entry) => /torte|black|usa|^eur|^uk$/i.test(entry)), candidates.join(', '));
    assert.ok(parseLabelText(SHOE_LABEL_B).brandCandidates.includes('Saucony Originals'));
  });

  it('does not mistake barcode digits, sizes or the product name for a model', () => {
    const reading = parseLabelText('1 95019 54117 7\n0195019541177\nPROGRID OMNI 9\nUS 9.5 UK 8.5 EUR 43 CM 27.5');
    assert.equal(reading.modelNumber, undefined);
    assert.equal(reading.batch, undefined);
  });

  it('tolerates the zero-for-O misread in a purchase order', () => {
    assert.equal(parseLabelText('P0#4700637748').batch, 'PO#4700637748');
  });

  it('does not leave the style code’s first letter stuck on the end of the name', () => {
    const wrapped = parseLabelText('PROGRID OMNI 9 S\n101835-1003\nSaucony\nPO\n84700637748');
    assert.equal(wrapped.name, 'Progrid Omni 9');
    assert.equal(wrapped.modelNumber, 'S101835-1003');
    assert.equal(wrapped.batch, 'PO84700637748');
    const spaced = parseLabelText('PROGRID OMNI 9 S 101835-1003\nPO84700637748');
    assert.equal(spaced.name, 'Progrid Omni 9');
    assert.equal(spaced.modelNumber, 'S101835-1003');
  });
});

describe('parseLabelText on other labels', () => {
  it('reads labelled model, serial and brand from a rating plate', () => {
    const reading = parseLabelText('Brand: Makita\nModel DHP486Z\nS/N: 98A7Z31B\n18V 3.0Ah\nMade in Japan');
    assert.equal(reading.brand, 'Makita');
    assert.equal(reading.modelNumber, 'DHP486Z');
    assert.equal(reading.serialNumber, '98A7Z31B');
    assert.equal(reading.batch, undefined);
  });

  it('reads a labelled style or SKU, ahead of any bare code', () => {
    assert.equal(parseLabelText('Style No: AB1234-567\nDB351SDANZ').modelNumber, 'AB1234-567');
    assert.equal(parseLabelText('SKU: 4500123\nAnother line').modelNumber, '4500123');
  });

  it('finds a bare model-shaped code but never a voltage or a volume', () => {
    assert.equal(parseLabelText('Ninja BlendBoss\nDB351SDANZ\n220-240V~ 50/60Hz 1000W').modelNumber, 'DB351SDANZ');
    assert.equal(parseLabelText('220-240V~ 50Hz 1000W\n500ML\n100ML').modelNumber, undefined);
  });

  it('names the product and ignores the street, the postcode and the distributor', () => {
    const reading = parseLabelText(
      [
        'Ninja BlendBoss',
        'DB351SDANZ',
        'S/N R13X3099F3A4',
        'Distributed by SharkNinja Australia Pty Ltd',
        '45 Clarence St, Sydney NSW 2000',
        'Level 4, 100 George Street, Melbourne VIC 3000',
      ].join('\n')
    );
    assert.equal(reading.name, 'Ninja BlendBoss');
    assert.equal(reading.modelNumber, 'DB351SDANZ');
    assert.equal(reading.serialNumber, 'R13X3099F3A4');
    assert.equal(parseLabelText('Ninja BlendBoss 45 Clarence St, Sydney NSW 2000\nDB351SDANZ').name, 'Ninja BlendBoss');
    assert.equal(parseLabelText('45 Clarence St, Sydney NSW 2000\nDB351SDANZ').name, undefined);
    assert.equal(parseLabelText('Suite 12, 8 Collins Rd, Brisbane QLD 4000\nDB351SDANZ').name, undefined);
  });

  it('gives a photo pin only the number that field asked for', () => {
    const plate = ['Model: DB351SDANZ', 'S/N: R13X3099F3A4', 'Ninja BlendBoss'].join('\n');
    assert.equal(numberForPlate(plate, 'model'), 'DB351SDANZ');
    assert.equal(numberForPlate(plate, 'serial'), 'R13X3099F3A4');
    assert.equal(numberForPlate('S/N: R13X3099F3A4', 'model'), undefined);
    assert.equal(numberForPlate('Model: DB351SDANZ', 'serial'), undefined);
    assert.equal(numberForPlate('DB351SDANZ', 'model'), 'DB351SDANZ');
    assert.equal(numberForPlate('DB351SDANZ', 'serial'), 'DB351SDANZ');
    assert.equal(
      numberForPlate(['Ninja BlendBoss', 'DB351SDANZ', '220-240V~ 50/60Hz 1000W'].join('\n'), 'serial'),
      undefined
    );
    assert.equal(numberForPlate('', 'model'), undefined);
  });

  it('reads a lot or batch number, and ignores the word "polyester"', () => {
    assert.equal(parseLabelText('LOT: A24B0501').batch, 'A24B0501');
    assert.equal(parseLabelText('Batch No 77123X').batch, '77123X');
    assert.equal(parseLabelText('100% polyester 123456').batch, undefined);
    assert.equal(parseLabelText('PO BOX 123456').batch, undefined);
  });

  it('takes a brand from a trademark mark or a website as a candidate', () => {
    const reading = parseLabelText('Breville® the Barista Express\nwww.breville.com.au\nBES870');
    assert.ok(reading.brandCandidates.includes('Breville'));
    assert.equal(reading.modelNumber, 'BES870');
  });

  it('takes the title printed beside an Amazon FNSKU code, without the country prefix', () => {
    const reading = parseLabelText(['X0018ZC68F', 'AU GOTCOZY Air Heated Underblanket-Queen', 'New', 'Made in China'].join('\n'));
    assert.equal(reading.name, 'Gotcozy Air Heated Underblanket-Queen');
    assert.equal(parseLabelText('AU GOTCOZY Air Heated Underblanket-Queen\nX0018ZC68F').name, 'Gotcozy Air Heated Underblanket-Queen');
  });

  it('names a boxed product from its title line, not from the marketing bullets under it', () => {
    const box = [
      'Infrared Heat Lamp',
      '275W',
      'Main Benefits',
      '• Instant and comfortable warmth.',
      '• Compatible with most bathroom heaters,',
      '• Reflector to intensify direct heat',
      '• Safe for use in bathrooms and wet areas',
      'Product Specifications',
      'Voltage 240V AC 50Hz',
      'Model: L275HLES',
      '9 321001 160571',
    ].join('\n');
    const reading = parseLabelText(box);
    assert.equal(reading.modelNumber, 'L275HLES');
    assert.equal(reading.name, 'Infrared Heat Lamp 275W');
    assert.ok(!reading.brandCandidates.some((entry) => /benefits|compatible|instant|specifications/i.test(entry)), reading.brandCandidates.join(', '));
  });

  it('never makes a sentence, a bullet or a section heading the name', () => {
    for (const line of [
      '• Compatible with most bathroom heaters,',
      'Provides instant and comfortable warmth',
      'Main Benefits',
      'Product Specifications',
      'ETL Certified safe',
      'Machine wash and dryer safe.',
    ]) {
      assert.equal(parseLabelText(`${line}\nModel: L275HLES`).name, undefined, line);
    }
  });

  it('leaves the name blank for a slogan on a panel that carries no code of its own', () => {
    const panel = ['MAXIMUM WARMTH', 'Easy 3-setting push button design.', 'Machine wash and dryer safe.', 'ETL Certified safe'].join('\n');
    const reading = parseLabelText(panel);
    assert.equal(reading.name, undefined);
    assert.equal(labelHasIdentity(reading), false);
  });

  it('does not take a bare marketplace code as a name', () => {
    assert.equal(parseLabelText('X0018ZC68F').name, undefined);
    assert.equal(parseLabelText('B07XJ8C8F5\n1 95019 54117 7').name, undefined);
  });

  it('returns an empty reading for empty or noisy text', () => {
    assert.deepEqual(parseLabelText(''), { brandCandidates: [] });
    const noise = parseLabelText('...\n--\n12\nUSA');
    assert.equal(noise.name, undefined);
    assert.equal(labelHasIdentity(noise), false);
  });
});

describe('labelHasIdentity', () => {
  it('needs a model, a serial, a batch, or a stated brand and name', () => {
    assert.equal(labelHasIdentity(parseLabelText(SHOE_LABEL_A)), true);
    assert.equal(labelHasIdentity(parseLabelText('S/N: 98A7Z31B')), true);
    assert.equal(labelHasIdentity({ brandCandidates: [], name: 'Progrid Omni 9' }), false);
    assert.equal(labelHasIdentity({ brandCandidates: [], name: 'Progrid Omni 9', brand: 'Saucony' }), true);
  });
});

describe('listingAgreesWithLabel', () => {
  const shoe = parseLabelText(SHOE_LABEL_A);

  it('agrees when the listing shares a word of the label name or brand', () => {
    assert.equal(listingAgreesWithLabel(shoe, { title: "Saucony Men's Progrid Omni 9 Running Shoe", brand: 'Saucony' }), true);
    assert.equal(listingAgreesWithLabel(shoe, { title: 'Omni 9 Trainer' }), true);
  });

  it('agrees when the listing carries the label model number, whatever its words', () => {
    assert.equal(listingAgreesWithLabel(shoe, { title: 'Trainer', model: 'S101835-1003' }), true);
    assert.equal(listingAgreesWithLabel(shoe, { title: 'Trainer s101835 1003 black' }), true);
  });

  it('disagrees when the listing is for a different product', () => {
    assert.equal(
      listingAgreesWithLabel(shoe, { title: 'Armani Beauty Stronger With You Absolutely Parfum', brand: 'Armani Beauty', model: '260662' }),
      false
    );
  });

  it('ignores common words such as "men" and "with" when comparing', () => {
    const label = parseLabelText('Stronger With You\nMEN\n260662');
    assert.equal(listingAgreesWithLabel(label, { title: 'Hoodie for Men with Pockets' }), false);
  });

  it('has nothing to contradict when there is no label, or only a number on it', () => {
    assert.equal(listingAgreesWithLabel(undefined, { title: 'Anything' }), true);
    assert.equal(listingAgreesWithLabel(parseLabelText('S/N: 4800123456'), { title: 'Anything at all' }), true);
  });
});

describe('trimLabelText', () => {
  it('caps the text and drops carriage returns', () => {
    assert.equal(trimLabelText('a\r\nb '), 'a\nb');
    assert.equal(trimLabelText('x'.repeat(5000)).length, 3000);
  });
});

describe('brandFromListings', () => {
  const reading = parseLabelText(SHOE_LABEL_A);

  it('picks the candidate that listings put in front of the product name', () => {
    const brand = brandFromListings(reading, [
      { title: 'Saucony Progrid Omni 9 Black' },
      { title: 'Saucony Progrid Omni 9 Womens' },
      { title: 'Saucony Originals Progrid Omni 9 On Feet' },
    ]);
    assert.equal(brand, 'Saucony');
  });

  it('prefers the longer phrase when listings agree on both', () => {
    const both = parseLabelText(SHOE_LABEL_B);
    const brand = brandFromListings(both, [
      { title: 'Saucony Originals Progrid Omni 9 Black' },
      { title: 'Saucony Originals Progrid Omni 9' },
    ]);
    assert.equal(brand, 'Saucony Originals');
  });

  it('trusts nothing when listings do not match the name or lead with a candidate', () => {
    assert.equal(brandFromListings(reading, [{ title: 'Hommes sock pack' }, { title: 'Black running shoe' }]), undefined);
    assert.equal(brandFromListings(reading, [{ title: 'Progrid Omni 9 Saucony' }]), undefined);
    assert.equal(brandFromListings(reading, []), undefined);
  });

  it('can vouch for a brand using a model code when the label has no product name', () => {
    const plate = parseLabelText('Makita\nDHP486Z\n18V');
    assert.equal(plate.name, undefined);
    assert.equal(brandFromListings(plate, [{ title: 'Makita DHP486Z 18V Brushless Hammer Drill' }]), 'Makita');
  });

  it('counts a listing\'s own brand field as a vote', () => {
    assert.equal(brandFromListings(reading, [{ title: 'Progrid Omni 9 Black', brand: 'Saucony' }]), 'Saucony');
  });
});

/** A search that only completes what was typed, as the keyless catalogs do: it has nothing for words nobody searches. */
function completions(real: readonly string[]) {
  const asked: string[] = [];
  const search = async (query: string) => {
    asked.push(query);
    const lower = query.toLowerCase();
    return real.filter((title) => title.toLowerCase().startsWith(lower)).map((title) => ({ title }));
  };
  return { asked, search };
}

describe('brandFromSearch', () => {
  const SHOE = [
    'Saucony Progrid Omni 9 Black',
    'Saucony Progrid Omni 9 Mens',
    'Saucony Originals Progrid Omni 9 Road Running Shoes',
    'Progrid Omni 9 Black',
  ];

  it('finds a brand when search only completes the text it is given, and prefers the brand to its line', async () => {
    const { asked, search } = completions(SHOE);
    // Label B prints "Saucony Originals" first, so both the line and the brand are tried.
    const reading = parseLabelText(SHOE_LABEL_B);
    assert.deepEqual(reading.brandCandidates.slice(0, 2), ['Saucony Originals', 'Saucony']);
    assert.equal(await brandFromSearch(reading, search), 'Saucony');
    assert.ok(asked.length <= 3, asked.join(' | '));
  });

  it('drops colour and size words, which have no completions', async () => {
    const { search } = completions(SHOE);
    const reading = { brandCandidates: ['Torte Black', 'Moyen'], name: 'Progrid Omni 9' };
    assert.equal(await brandFromSearch(reading, search), undefined);
  });

  it('uses listings that name the brand without asking for more', async () => {
    const reading = parseLabelText(SHOE_LABEL_A);
    const brand = await brandFromSearch(reading, async () => [
      { title: 'Saucony ProGrid Omni 9 Sneaker', brand: 'Saucony' },
    ]);
    assert.equal(brand, 'Saucony');
  });

  it('gives no brand when search fails or the label has no candidates', async () => {
    const reading = parseLabelText(SHOE_LABEL_A);
    assert.equal(
      await brandFromSearch(reading, async () => {
        throw new Error('offline');
      }),
      undefined
    );
    assert.equal(await brandFromSearch({ brandCandidates: [], name: 'Progrid Omni 9' }, async () => []), undefined);
    assert.equal(await brandFromSearch({ brandCandidates: ['Saucony'] }, async () => []), undefined);
  });
});

describe('labelCodeCandidates', () => {
  const LABEL = ['Saucony', 'Progrid Omni 9', 'S101835-1003', 'PO#4700637748', 'Style ZX-4410B', 'Made in Vietnam'].join('\n');

  it('offers the codes on the label that no field holds yet', () => {
    assert.deepEqual(labelCodeCandidates(LABEL, ['S101835-1003']), ['PO#4700637748', 'ZX-4410B']);
  });

  it('offers nothing once every code is in the form, however it is punctuated', () => {
    assert.deepEqual(labelCodeCandidates(LABEL, ['s101835 1003', 'po4700637748', 'ZX4410B']), []);
  });

  it('leaves plain digit runs to the barcode, and marketplace codes out', () => {
    assert.deepEqual(labelCodeCandidates('4006381333931\nX0018ZC68F\nB07XJ8C8F5', []), []);
  });

  it('offers a code once, at most six, and nothing for empty text', () => {
    assert.deepEqual(labelCodeCandidates('ZX-4410B zx-4410b ZX4410B', []), ['ZX-4410B']);
    const many = Array.from({ length: 10 }, (_, index) => `AB-${1000 + index}X`).join(' ');
    assert.equal(labelCodeCandidates(many, []).length, 6);
    assert.deepEqual(labelCodeCandidates('', []), []);
  });
});

describe('regulatory marks and ratings on a plate', () => {
  const PLATE = ['Pro Blender', 'Model: BL770', '120V~ 50/60Hz 1200W', 'FCC ID: 2AB12-XY99', 'IC: 1234A-XY99', 'RCM E247021', 'CAN ICES-003(B)/NMB-003(B)'].join('\n');

  it('keeps the labelled model and takes none of the marks for it', () => {
    assert.equal(parseLabelText(PLATE).modelNumber, 'BL770');
    assert.equal(numberForPlate(PLATE, 'model'), 'BL770');
  });

  it('does not name a model when the only code-shaped words are approvals and ratings', () => {
    const marks = ['Pro Blender', '100-240VAC 50/60Hz', 'FCC ID: 2AB12-XY99', 'IC: 1234A-XY99', 'RCM E247021', 'CAN ICES-003(B)/NMB-003(B)', 'EN60950-1'].join('\n');
    assert.equal(parseLabelText(marks).modelNumber, undefined);
    assert.equal(numberForPlate(marks, 'model'), undefined);
  });

  it('does not take an Hz rating or a supplier number on its own for a model', () => {
    assert.equal(numberForPlate('50/60Hz', 'model'), undefined);
    assert.equal(numberForPlate('E247021', 'model'), undefined);
    assert.equal(numberForPlate('ICES-003', 'model'), undefined);
  });

  it('does not take the digits under a product barcode for a model or a serial', () => {
    assert.equal(numberForPlate('4006381333931', 'model'), undefined);
    assert.equal(numberForPlate('036000291452', 'serial'), undefined);
    // The same digits without a correct check digit are a number someone printed on purpose.
    assert.equal(numberForPlate('4006381333932', 'serial'), '4006381333932');
  });

  it('still reads a genuine code that only resembles a rating', () => {
    assert.equal(numberForPlate('Model: 12-345-6789AB', 'model'), '12-345-6789AB');
  });
});
