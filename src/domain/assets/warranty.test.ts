import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { warrantyEndAfterPurchaseChange } from './warranty';

describe('warranty end after the purchase date changes', () => {
  it('moves a standard term with the date', () => {
    assert.equal(warrantyEndAfterPurchaseChange('2026-12-15', '2025-12-15', '2027-12-15'), '2026-12-15');
    assert.equal(warrantyEndAfterPurchaseChange('2026-12-15', '2024-06-01', '2028-12-15'), '2026-06-01');
    assert.equal(warrantyEndAfterPurchaseChange('2026-12-15', '2026-01-31', '2029-12-15'), '2029-01-31');
  });

  it('shows the cover as ended for an item bought long ago', () => {
    // The default first year runs from the day Quick Save was pressed; the receipt says it was bought two years back.
    assert.equal(warrantyEndAfterPurchaseChange('2026-12-15', '2024-12-15', '2027-12-15'), '2025-12-15');
  });

  it('leaves an end date the owner typed in alone', () => {
    assert.equal(warrantyEndAfterPurchaseChange('2026-12-15', '2025-01-01', '2028-03-09'), '2028-03-09');
  });

  it('leaves everything alone when a date is not a date', () => {
    assert.equal(warrantyEndAfterPurchaseChange('', '2025-01-01', '2027-12-15'), '2027-12-15');
    assert.equal(warrantyEndAfterPurchaseChange('2026-12-15', '3/11/2025', '2027-12-15'), '2027-12-15');
    assert.equal(warrantyEndAfterPurchaseChange('2026-12-15', '2025-01-01', ''), '');
  });
});
