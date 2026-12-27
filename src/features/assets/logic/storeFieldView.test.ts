import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { storeBadge, storeBadgeHtml } from '@/domain/stores/badge';

import { matchRetailer } from './retailers';
import { storeFieldView } from './storeFieldView';

describe('Purchased from store view', () => {
  it('resolves The Good Guys by name and by its website', () => {
    assert.equal(matchRetailer('The Good Guys')?.name, 'The Good Guys');
    assert.equal(matchRetailer('thegoodguys.com.au')?.name, 'The Good Guys');
    assert.equal(matchRetailer('https://www.thegoodguys.com.au/product/123')?.name, 'The Good Guys');
    assert.equal(matchRetailer('thegoodguys')?.name, 'The Good Guys');
  });

  it('uses the Good Guys GG mark, and an icon fallback rather than guessed initials for unknown shops', () => {
    const goodGuys = storeBadge('The Good Guys');
    assert.equal(goodGuys.known, true);
    assert.equal(goodGuys.monogram, 'GG');
    assert.match(storeBadgeHtml('The Good Guys'), />GG</);

    const corner = storeBadge('Corner shop');
    assert.equal(corner.known, false);
    const html = storeBadgeHtml('Corner shop');
    assert.doesNotMatch(html, />[A-Z]{2}</);
    assert.match(html, /<svg/);
  });

  it('keeps the source-derived store for the badge without showing a caption under the field', () => {
    const view = storeFieldView('', [{ key: 'Source', value: 'https://www.thegoodguys.com.au/product/123' }]);
    assert.equal(view.badgeName, 'The Good Guys');
    assert.equal(view.sourceName, 'The Good Guys');
    assert.equal(view.showCaption, false);
    const unknown = storeFieldView('Corner shop', []);
    assert.equal(unknown.badgeName, 'Corner shop');
    assert.equal(unknown.matched, undefined);
    assert.equal(unknown.showCaption, false);
  });
});
