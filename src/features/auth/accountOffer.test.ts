import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { shouldOfferAccount } from './accountOffer';

describe('shouldOfferAccount', () => {
  it('offers once a guest has at least one real item and has not been asked', () => {
    assert.equal(shouldOfferAccount({ authStatus: 'signedOut', ownItemCount: 1, alreadyOffered: false }), true);
    assert.equal(shouldOfferAccount({ authStatus: 'signedOut', ownItemCount: 4, alreadyOffered: false }), true);
  });

  it('waits while auth, the count, or the preference is still loading', () => {
    assert.equal(shouldOfferAccount({ authStatus: 'loading', ownItemCount: 1, alreadyOffered: false }), false);
    assert.equal(shouldOfferAccount({ authStatus: 'signedOut', ownItemCount: undefined, alreadyOffered: false }), false);
    assert.equal(shouldOfferAccount({ authStatus: 'signedOut', ownItemCount: 1, alreadyOffered: undefined }), false);
  });

  it('stays quiet for signed-in people, empty vaults, and a prior Not now', () => {
    assert.equal(shouldOfferAccount({ authStatus: 'signedIn', ownItemCount: 1, alreadyOffered: false }), false);
    assert.equal(shouldOfferAccount({ authStatus: 'signedOut', ownItemCount: 0, alreadyOffered: false }), false);
    assert.equal(shouldOfferAccount({ authStatus: 'signedOut', ownItemCount: 1, alreadyOffered: true }), false);
  });
});
