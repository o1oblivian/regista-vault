import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { matchRetailer, retailerSuggestions } from './retailers';

describe('retailer lookup', () => {
  it('normalises short and mixed-case shop names to the official one', () => {
    assert.equal(matchRetailer('jb hifi')?.name, 'JB Hi-Fi');
    assert.equal(matchRetailer('JB HI-FI')?.name, 'JB Hi-Fi');
    assert.equal(matchRetailer('jbhifi')?.name, 'JB Hi-Fi');
    assert.equal(matchRetailer('jb')?.name, 'JB Hi-Fi');
    assert.equal(matchRetailer('harvey norman')?.name, 'Harvey Norman');
    assert.equal(matchRetailer('HARVEY NORMAN')?.name, 'Harvey Norman');
    assert.equal(matchRetailer('harvey')?.name, 'Harvey Norman');
    assert.equal(matchRetailer('walmart')?.name, 'Walmart');
    assert.equal(matchRetailer('amazon.com.au')?.name, 'Amazon AU');
    assert.equal(matchRetailer('amazon')?.name, 'Amazon');
    assert.equal(matchRetailer('the good guys')?.name, 'The Good Guys');
    assert.equal(matchRetailer('GOODGUYS')?.name, 'The Good Guys');
    assert.equal(matchRetailer('goodguys')?.name, 'The Good Guys');
    assert.equal(matchRetailer('thegoodguys')?.name, 'The Good Guys');
    assert.equal(matchRetailer('best buy')?.name, 'Best Buy');
    assert.equal(matchRetailer('big w')?.name, 'Big W');
  });

  it('covers the listed Australian and global shops with aliases', () => {
    const names = new Set(
      ['The Good Guys', 'JB Hi-Fi', 'Harvey Norman', 'Myer', 'David Jones', 'Apple', 'Amazon', 'Bunnings', 'Officeworks', 'Kmart', 'Target', 'Big W', 'Bing Lee', 'Appliances Online', 'Costco', 'Catch', 'eBay', 'Samsung', 'Best Buy', 'Walmart'].map(
        (name) => matchRetailer(name)?.name
      )
    );
    assert.equal(names.has(undefined), false);
    assert.equal(names.size, 20);
    assert.equal(matchRetailer('bing')?.name, 'Bing Lee');
    assert.equal(matchRetailer('appliancesonline')?.name, 'Appliances Online');
    assert.equal(matchRetailer('catchoftheday')?.name, 'Catch');
    assert.equal(matchRetailer('ebay.com.au')?.name, 'eBay');
    assert.equal(matchRetailer('davidjones')?.name, 'David Jones');
    assert.equal(matchRetailer('dj')?.name, 'David Jones');
  });

  it('keeps a shop that is not on the list as typed', () => {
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
