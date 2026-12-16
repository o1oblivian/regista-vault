import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { locationInfo, locationOptions, placesFor, selectedPlace, taxName } from './locationPlaces';

describe('where it is kept', () => {
  it('offers household places to a personal account and workplace places to a business', () => {
    assert.deepEqual(placesFor('personal'), [
      'Home', 'Kitchen', 'Living room', 'Bedroom', 'Wardrobe', 'Home office', 'Garage', 'Workshop', 'Outdoor', 'Vehicle', 'Storage', 'Safe',
    ]);
    assert.deepEqual(placesFor('business'), [
      'Office', 'Warehouse', 'Workshop', 'Shop', 'Server room', 'Vehicle', 'Site', 'Storage', 'Home office', 'Outdoor',
    ]);
    assert.equal(locationOptions('personal', '').find((option) => option.value === 'Workshop')?.label, 'Workshop / shed');
    assert.equal(locationOptions('personal', '').find((option) => option.value === 'Vehicle')?.label, 'Vehicle / van');
    assert.equal(locationOptions('personal', '').find((option) => option.value === 'Storage')?.label, 'Storage / attic / laundry');
    assert.equal(locationOptions('business', '').find((option) => option.value === 'Workshop')?.label, 'Workshop / site');
    assert.equal(locationOptions('business', '').find((option) => option.value === 'Shop')?.label, 'Retail / storefront');
    assert.equal(locationOptions('business', '').find((option) => option.value === 'Vehicle')?.label, 'Fleet / work vehicle');
    assert.equal(locationOptions('personal', '', 'work').find((option) => option.value === 'Server room')?.label, 'Server room');
    assert.deepEqual(placesFor('personal', 'work'), placesFor('business'));
    assert.equal(locationOptions('personal', '').find((option) => option.value === 'Wardrobe')?.label, 'Wardrobe');
    assert.equal(selectedPlace('personal', 'wardrobe'), 'Wardrobe');
    assert.deepEqual(placesFor('dual'), placesFor('personal'));
  });

  it('keeps a saved place that is not on the list', () => {
    const options = locationOptions('personal', 'Hallway');
    assert.equal(options[0].value, 'Hallway');
    assert.equal(selectedPlace('business', 'office'), 'Office');
  });

  it('names the tax for the currency and says a household place is generally not claimed', () => {
    assert.equal(taxName('AUD'), 'GST');
    assert.equal(taxName('USD'), 'sales tax');
    assert.equal(taxName('GBP'), 'VAT');
    assert.equal(taxName('JPY'), 'consumption tax');
    assert.match(locationInfo('personal', 'AUD').message, /not claimed as GST/);
    assert.match(locationInfo('business', 'USD').message, /sales tax/);
    assert.match(locationInfo('personal', 'AUD').message, /does not decide/);
  });
});
