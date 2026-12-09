import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isListingCheckDue, nextListingCheckAt, parseSalePrice, saleDelta, LISTING_CHECK_DAYS } from './saleCheck';

const DAY = 24 * 60 * 60 * 1000;
const LISTED = 1_700_000_000_000;

describe('listing check-in', () => {
  it('asks after 3, 7 and 14 days, then every 14 days', () => {
    assert.deepEqual(LISTING_CHECK_DAYS, [3, 7, 14]);
    assert.equal(nextListingCheckAt(LISTED, LISTED), LISTED + 3 * DAY);
    assert.equal(nextListingCheckAt(LISTED, LISTED + 3 * DAY), LISTED + 7 * DAY);
    assert.equal(nextListingCheckAt(LISTED, LISTED + 7 * DAY), LISTED + 14 * DAY);
    assert.equal(nextListingCheckAt(LISTED, LISTED + 14 * DAY), LISTED + 28 * DAY);
    assert.equal(nextListingCheckAt(LISTED, LISTED + 20 * DAY), LISTED + 28 * DAY);
  });

  it('is due only while the item is still listed and the check time has arrived', () => {
    const checkAt = LISTED + 3 * DAY;
    assert.equal(isListingCheckDue({ listingStatus: 'listed', listingCheckAt: checkAt }, checkAt), true);
    assert.equal(isListingCheckDue({ listingStatus: 'listed', listingCheckAt: checkAt }, checkAt - 1), false);
    assert.equal(isListingCheckDue({ listingStatus: 'sold', listingCheckAt: checkAt }, checkAt + DAY), false);
    assert.equal(isListingCheckDue({ listingStatus: 'listed' }, checkAt), false);
  });
});

describe('sale price', () => {
  it('compares the sale with the purchase price and accepts a free handover', () => {
    assert.deepEqual(saleDelta(1899, 550), { direction: 'down', difference: 1349 });
    assert.deepEqual(saleDelta(100, 140), { direction: 'up', difference: 40 });
    assert.deepEqual(saleDelta(100, 100), { direction: 'even', difference: 0 });
    assert.equal(parseSalePrice('550'), 550);
    assert.equal(parseSalePrice('0'), 0);
    assert.equal(parseSalePrice(''), null);
    assert.equal(parseSalePrice('free'), null);
  });
});
