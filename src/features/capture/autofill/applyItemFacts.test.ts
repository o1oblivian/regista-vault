import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { specValue } from '@/features/assets/categoryFields';
import { emptyFormValues, newSpecRow, type AssetFormValues } from '@/features/assets/form/formValues';

import {
  hasPageDetails,
  mergeItemFacts,
  noteOrigins,
  pageFillOutcome,
  pruneOrigins,
  undoItemFacts,
  type FactOrigin,
  type FactOrigins,
  type FilledFact,
} from './applyItemFacts';
import type { ItemFacts } from './itemFacts';

type Step = [FactOrigin, ItemFacts];

const form = (patch: Partial<AssetFormValues> = {}): AssetFormValues => ({ ...emptyFormValues(), ...patch });

/** Applies sources one after another, as the form does. */
function run(start: AssetFormValues, ...steps: Step[]) {
  let values = start;
  let origins: FactOrigins = {};
  let filled: FilledFact[] = [];
  for (const [origin, facts] of steps) {
    const result = mergeItemFacts(values, origins, facts, origin);
    values = { ...values, ...result.patch };
    origins = result.origins;
    filled = result.filled;
  }
  return { values, origins, filled };
}

describe('priority', () => {
  const order: FactOrigin[] = ['category hint', 'barcode lookup', 'product page', 'rating plate'];

  it('the stronger source wins, in whatever order the two arrive', () => {
    for (const [index, weak] of order.entries()) {
      for (const strong of order.slice(index + 1)) {
        const low: Step = [weak, { modelNumber: 'WEAK1', voltage: '110 V' }];
        const high: Step = [strong, { modelNumber: 'STRONG1', voltage: '230 V' }];
        for (const steps of [[low, high], [high, low]]) {
          const { values } = run(form(), ...steps);
          assert.equal(values.modelNumber, 'STRONG1', `${weak} and ${strong}`);
          assert.equal(specValue(values.specs, 'Voltage'), '230 V', `${weak} and ${strong}`);
        }
      }
    }
  });

  it('nothing replaces what the owner typed or edited', () => {
    const typed = form({ brand: 'Mine', specs: [newSpecRow('Voltage', '100 V'), newSpecRow('Capacity (kg)', '7')] });
    const { values, filled } = run(typed, ['rating plate', { brand: 'LG', voltage: '230 V', capacity: '8 kg' }]);
    assert.deepEqual(values, typed);
    assert.deepEqual(filled, []);

    const page = run(form(), ['product page', { brand: 'LG' }]);
    const edited = { ...page.values, brand: 'LG Electronics' };
    assert.deepEqual(mergeItemFacts(edited, page.origins, { brand: 'Haier' }, 'rating plate').patch, {});
  });

  it('a value typed back after an edit is still the owner’s', () => {
    const page = run(form(), ['product page', { brand: 'LG' }]);
    const origins = pruneOrigins({ ...page.values, brand: 'L' }, page.origins);
    assert.deepEqual(mergeItemFacts(page.values, origins, { brand: 'Haier' }, 'rating plate').patch, {});
  });

  it('reading the same source again corrects it, and equal strength keeps the first', () => {
    const again = run(form(), ['rating plate', { modelNumber: 'BE5870' }], ['rating plate', { modelNumber: 'BES870' }]);
    assert.equal(again.values.modelNumber, 'BES870');
    const equal = run(form(), ['barcode lookup', { modelNumber: 'A1' }], ['receipt', { modelNumber: 'B1' }]);
    assert.equal(equal.values.modelNumber, 'A1');
  });

  it('agreement raises trust without changing the value', () => {
    const { values, filled } = run(
      form(),
      ['barcode lookup', { modelNumber: 'GS-B635PL' }],
      ['rating plate', { modelNumber: 'GSB635PL' }],
      ['product page', { modelNumber: 'OTHER1' }]
    );
    assert.equal(values.modelNumber, 'GS-B635PL');
    assert.deepEqual(filled, []);
  });

  it('takes a serial number from the plate only', () => {
    for (const origin of ['product page', 'barcode lookup', 'item photo', 'receipt', 'category hint'] as const) {
      assert.equal(run(form(), [origin, { serialNumber: 'A1234567' }]).values.serialNumber, '', origin);
    }
    assert.equal(run(form(), ['rating plate', { serialNumber: 'A1234567' }]).values.serialNumber, 'A1234567');
  });

  it('leaves a field emptied during the read, and a link that is already there', () => {
    assert.deepEqual(mergeItemFacts(form(), {}, { brand: 'LG' }, 'rating plate', ['brand']).patch, {});
    const linked = run(form(), ['barcode lookup', { source: 'https://lg.com/a' }], ['product page', { source: 'https://shop.com/b' }]);
    assert.equal(specValue(linked.values.specs, 'Source'), 'https://lg.com/a');
  });

  it('treats a page result with only a link as no-op and suppresses a filled banner', () => {
    assert.equal(hasPageDetails({ source: 'https://shop.com/a' }), false);
    assert.equal(hasPageDetails({ source: 'https://shop.com/a', modelNumber: 'A1' }), true);
    const sourceOnly = mergeItemFacts(form(), {}, { source: 'https://shop.com/a' }, 'product page');
    assert.equal(pageFillOutcome(sourceOnly.filled), 'nothing');
    assert.equal(pageFillOutcome([]), 'nothing');
    const withModel = mergeItemFacts(form(), {}, { source: 'https://shop.com/a', modelNumber: 'A1' }, 'product page');
    assert.equal(pageFillOutcome(withModel.filled), 'filled');
  });

  it('counts spec-only page fields as details and suppresses the banner when the delta is empty', () => {
    const page = { source: 'https://shop.example/p/unit', capacity: '13.5 kWh', weight: '12.5 kg' };
    assert.equal(hasPageDetails(page), true);
    const first = run(form(), ['product page', page]);
    assert.equal(specValue(first.values.specs, 'Capacity'), '13.5 kWh');
    assert.equal(specValue(first.values.specs, 'Weight'), '12.5 kg');
    assert.equal(pageFillOutcome(first.filled), 'filled');

    const repeated = mergeItemFacts(first.values, first.origins, page, 'product page');
    assert.deepEqual(repeated.filled, []);
    assert.deepEqual(repeated.patch, {});
    assert.equal(pageFillOutcome(repeated.filled), 'nothing');
  });

  it('fills size and compatible with, and marks inferred page hints for the banner', () => {
    const { values, filled } = run(form({ category: 'accessories' }), [
      'product page',
      {
        size: '1 m',
        compatibleWith: 'Samsung Galaxy S / Z Fold / Z Flip',
        brand: 'Samsung',
        power: '45',
        inferred: ['brand', 'compatibleWith', 'power'],
      },
    ]);
    assert.equal(specValue(values.specs, 'Size'), '1 m');
    assert.equal(specValue(values.specs, 'Compatible with'), 'Samsung Galaxy S / Z Fold / Z Flip');
    assert.deepEqual(filled.filter((entry) => entry.inferred).map((entry) => entry.key), ['brand', 'compatibleWith', 'power']);
    assert.equal(filled.find((entry) => entry.key === 'size')?.inferred, undefined);
  });

  it('fills model, colour and screen size from a product page and keeps what the owner typed', () => {
    const page = { modelNumber: 'SM-S938BZKAATS_11901334143', colour: 'Titanium Black / Black', screenSize: '6.9"' };
    const empty = run(form({ category: 'electronics' }), ['product page', page]);
    assert.equal(empty.values.modelNumber, 'SM-S938BZKAATS_11901334143');
    assert.equal(specValue(empty.values.specs, 'Colour'), 'Titanium Black / Black');
    assert.equal(specValue(empty.values.specs, 'Screen size'), '6.9"');

    const typed = form({ category: 'electronics', modelNumber: 'MINE-1', specs: [newSpecRow('Colour', 'Green')] });
    const kept = run(typed, ['product page', page]);
    assert.equal(kept.values.modelNumber, 'MINE-1');
    assert.equal(specValue(kept.values.specs, 'Colour'), 'Green');
    assert.equal(specValue(kept.values.specs, 'Screen size'), '6.9"');
  });
});

describe('capacity and undo', () => {
  const fridge = form({ category: 'appliances', itemType: 'fridge' });

  it('uses the field of the item type when the unit matches, never two, and undo restores the old row', () => {
    const { values, origins, filled } = run(fridge, ['product page', { capacity: '8 kg' }], ['rating plate', { capacity: '450 L' }]);
    assert.equal(specValue(values.specs, 'Capacity (L)'), '450');
    assert.equal(specValue(values.specs, 'Capacity'), '');
    const specs = undoItemFacts(values, origins, filled).patch.specs ?? [];
    assert.equal(specValue(specs, 'Capacity'), '8 kg');
    assert.equal(specValue(specs, 'Capacity (L)'), '');
  });

  it('sees the same capacity under either name', () => {
    assert.deepEqual(run(fridge, ['barcode lookup', { capacity: '450 L' }], ['rating plate', { capacity: '450 L' }]).filled, []);
  });

  it('undo puts back the weaker value, which can then be replaced again', () => {
    const { values, origins, filled } = run(
      form(),
      ['product page', { brand: 'LG', voltage: '110 V' }],
      ['rating plate', { brand: 'Haier', voltage: '230 V', serialNumber: 'A1234567' }]
    );
    const undone = undoItemFacts(values, origins, filled);
    const back = { ...values, ...undone.patch };
    assert.equal(back.brand, 'LG');
    assert.equal(back.serialNumber, '');
    assert.equal(specValue(back.specs, 'Voltage'), '110 V');
    assert.equal(mergeItemFacts(back, undone.origins, { brand: 'Haier' }, 'rating plate').patch.brand, 'Haier');
  });

  it('undo leaves a field the owner has edited since', () => {
    const { values, origins, filled } = run(form(), ['rating plate', { brand: 'LG', modelNumber: 'X1' }]);
    assert.deepEqual(undoItemFacts({ ...values, brand: 'LG Electronics' }, origins, filled).patch, { modelNumber: '' });
  });
});

it('records values another part of the form wrote, and not the ones it left', () => {
  const before = form({ brand: 'Mine' });
  const origins = noteOrigins(before, { ...before, modelNumber: 'X1' }, {}, () => 'barcode lookup');
  assert.deepEqual(origins, { modelNumber: { origin: 'barcode lookup', value: 'X1' } });
});
