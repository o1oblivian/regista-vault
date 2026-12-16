import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { matchRetailer, retailerSuggestions } from './retailers';

describe('retailer lookup', () => {
  it('normalises short and mixed-case shop names to the official one', () => {
    assert.equal(matchRetailer('jb hifi')?.name, 'JB Hi-Fi');
    assert.equal(matchRetailer('JB HI-FI')?.name, 'JB Hi-Fi');
    assert.equal(matchRetailer('harvey norman')?.name, 'Harvey Norman');
    assert.equal(matchRetailer('HARVEY NORMAN')?.name, 'Harvey Norman');
    assert.equal(matchRetailer('walmart')?.name, 'Walmart');
    assert.equal(matchRetailer('amazon.com.au')?.name, 'Amazon AU');
    assert.equal(matchRetailer('amazon')?.name, 'Amazon');
    assert.equal(matchRetailer('the good guys')?.name, 'The Good Guys');
    assert.equal(matchRetailer('best buy')?.name, 'Best Buy');
    assert.equal(matchRetailer('big w')?.name, 'Big W');
  });

  it('keeps a shop that is not on the list', () => {
    assert.equal(matchRetailer('Corner shop'), undefined);
    assert.equal(matchRetailer(''), undefined);
  });

  it('offers matches while typing and stops once the official name is complete', () => {
    assert.ok(retailerSuggestions('har').some((shop) => shop.name === 'Harvey Norman'));
    assert.ok(retailerSuggestions('jb').some((shop) => shop.name === 'JB Hi-Fi'));
    assert.deepEqual(retailerSuggestions('Harvey Norman'), []);
    assert.deepEqual(retailerSuggestions('tv'), []);
  });

  it('keeps the published support address for the shops that print one', () => {
    assert.equal(matchRetailer('Bunnings')?.email, 'customersupport@bunnings.com.au');
    assert.equal(matchRetailer('Officeworks')?.email, 'support@officeworks.com.au');
    assert.equal(matchRetailer('Harvey Norman')?.email, undefined);
  });
});
