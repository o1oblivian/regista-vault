import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CHILD_LINK_ERROR,
  SELF_LINK_ERROR,
  linkableAccessories,
  linkableParents,
  parentLinkProblem,
  parentLookup,
} from './linking';

const items = [
  { id: 'phone', name: 'Samsung Galaxy S25 Ultra' },
  { id: 'case', name: 'Clear case', parentAssetId: 'phone' },
  { id: 'grip', name: 'Phone grip', parentAssetId: 'case' },
  { id: 'buds', name: 'Buds' },
  { id: 'buds-case', name: 'Buds case', parentAssetId: 'buds' },
];

describe('accessory linking rules', () => {
  it('refuses a self link and any parent that is one of the item\'s own accessories, at any depth', () => {
    const parentOf = parentLookup(items);
    assert.equal(parentLinkProblem('phone', 'phone', parentOf), SELF_LINK_ERROR);
    assert.equal(parentLinkProblem('phone', 'case', parentOf), CHILD_LINK_ERROR);
    assert.equal(parentLinkProblem('phone', 'grip', parentOf), CHILD_LINK_ERROR);
  });

  it('allows an unrelated item, an ancestor, and clearing the link', () => {
    const parentOf = parentLookup(items);
    assert.equal(parentLinkProblem('phone', 'buds', parentOf), null);
    assert.equal(parentLinkProblem('grip', 'case', parentOf), null);
    assert.equal(parentLinkProblem('grip', 'phone', parentOf), null);
    assert.equal(parentLinkProblem('phone', null, parentOf), null);
    assert.equal(parentLinkProblem('phone', '', parentOf), null);
  });

  it('lists parent candidates without the item itself or its accessories', () => {
    const options = linkableParents(items, 'phone').map((item) => item.id);
    assert.deepEqual(options, ['buds', 'buds-case']);
    assert.deepEqual(linkableParents(items, 'case').map((item) => item.id), ['phone', 'buds', 'buds-case']);
    assert.deepEqual(linkableParents(items, undefined).map((item) => item.id), items.map((item) => item.id));
  });

  it('lists existing items to link as an accessory without already linked ones or an ancestor loop', () => {
    assert.deepEqual(linkableAccessories(items, 'phone').map((item) => item.id), ['grip', 'buds', 'buds-case']);
    // Linking the phone under the case would make a loop through the phone.
    assert.deepEqual(linkableAccessories(items, 'case').map((item) => item.id), ['buds', 'buds-case']);
    assert.deepEqual(linkableAccessories(items, 'buds').map((item) => item.id), ['phone', 'case', 'grip']);
  });
});
