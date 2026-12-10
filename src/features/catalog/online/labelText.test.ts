import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { brandFromListings, brandFromSearch, labelHasIdentity, parseLabelText, trimLabelText } from './labelText';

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
