import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';

import { AUSTRALIAN_CONSUMER_LAW_NOTE, rightsNoteFor } from './consumerRights';
import { ESTIMATE_FLOOR, claimValuesOf, estimateCurrentValue, rollUp } from './valuation';

const TODAY = '2026-12-08';

describe('estimateCurrentValue', () => {
  it('declines in a straight line over the useful life', () => {
    // Tech has a 4 year life: half way through, half the value is left.
    assert.ok(Math.abs(estimateCurrentValue(1000, 'tech', '2024-12-08', TODAY) - 500) < 1);
  });

  it('never falls below the floor', () => {
    assert.equal(estimateCurrentValue(1000, 'tech', '2000-01-01', TODAY), 1000 * ESTIMATE_FLOOR);
  });

  it('assumes no decline for items that hold their value', () => {
    assert.equal(estimateCurrentValue(8000, 'watches', '2010-01-01', TODAY), 8000);
  });

  it('does not treat a future purchase date as negative age', () => {
    assert.equal(estimateCurrentValue(1000, 'tech', '2030-01-01', TODAY), 1000);
  });
});

describe('claimValuesOf', () => {
  it('uses the owner figures and says so', () => {
    const values = claimValuesOf(makeAsset({ replacementValue: 2000, actualCashValue: 900 }), TODAY);
    assert.equal(values.replacement, 2000);
    assert.equal(values.replacementSource, 'owner');
    assert.equal(values.acv, 900);
    assert.equal(values.acvSource, 'owner');
    assert.equal(values.acvNote, '');
  });

  it('falls back to the purchase price and a marked estimate', () => {
    const values = claimValuesOf(makeAsset({ category: 'tech', purchasePrice: 800, purchaseDate: '2024-12-08' }), TODAY);
    assert.equal(values.replacement, 800);
    assert.equal(values.replacementSource, 'purchase-price');
    assert.ok(Math.abs(values.acv - 400) < 1);
    assert.equal(values.acvSource, 'estimate');
    assert.ok(values.acvNote.includes('Not an appraisal'));
  });

  it('keeps the currency the item was bought in', () => {
    const values = claimValuesOf(makeAsset({ originalPrice: 99, originalCurrency: 'USD', purchasePrice: 150, currency: 'AUD' }), TODAY);
    assert.equal(values.currency, 'USD');
    assert.equal(values.purchase, 99);
  });

  it('estimates ACV from the replacement cost when only that was entered', () => {
    const values = claimValuesOf(
      makeAsset({ category: 'tech', purchasePrice: 500, replacementValue: 1000, purchaseDate: '2024-12-08' }),
      TODAY
    );
    assert.ok(Math.abs(values.acv - 500) < 1);
  });
});

describe('rollUp', () => {
  const assets = [
    makeAsset({ category: 'tech', location: 'Office', purchasePrice: 1000, replacementValue: 1200, actualCashValue: 700 }),
    makeAsset({ category: 'tech', location: 'Office', purchasePrice: 500, replacementValue: 600, actualCashValue: 300 }),
    makeAsset({ category: 'audio', location: 'Lounge', purchasePrice: 3000, replacementValue: 3500, actualCashValue: 2500 }),
  ];

  it('totals by room, largest replacement value first', () => {
    const { rows, total } = rollUp(assets, (asset) => asset.location, 'AUD', TODAY);
    assert.deepEqual(rows.map((row) => row.label), ['Lounge', 'Office']);
    assert.equal(rows[1].count, 2);
    assert.equal(rows[1].replacement, 1800);
    assert.equal(total.count, 3);
    assert.equal(total.purchase, 4500);
    assert.equal(total.replacement, 5300);
    assert.equal(total.acv, 3500);
    assert.equal(total.estimated, 0);
  });

  it('counts the rows that rest on an estimate and groups blank rooms together', () => {
    const { rows, total } = rollUp([makeAsset({ location: ' ' }), makeAsset({ location: '' })], (asset) => asset.location, 'AUD', TODAY);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].label, 'Not recorded');
    assert.equal(total.estimated, 2);
  });

  it('converts items bought in another currency into the home currency', () => {
    const { total } = rollUp(
      [makeAsset({ originalCurrency: 'USD', originalPrice: 100, purchasePrice: 152, currency: 'AUD', replacementValue: 100, actualCashValue: 100 })],
      (asset) => asset.category,
      'AUD',
      TODAY
    );
    assert.equal(total.replacement, 152);
  });
});

describe('consumer rights note', () => {
  it('is offered for Australian dollar records only', () => {
    assert.equal(rightsNoteFor('AUD'), AUSTRALIAN_CONSUMER_LAW_NOTE);
    assert.equal(rightsNoteFor('USD'), null);
  });

  it('stays information and never promises a remedy', () => {
    const text = AUSTRALIAN_CONSUMER_LAW_NOTE.body.join(' ');
    assert.ok(text.includes('not legal advice'));
    assert.ok(!/you are entitled|you will receive|guaranteed refund/i.test(text));
  });
});
