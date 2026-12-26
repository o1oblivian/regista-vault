import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { paywallErrorMessage } from './paywallCopy';

describe('paywallErrorMessage', () => {
  it('uses the store error message when one is given', () => {
    assert.equal(paywallErrorMessage({ message: '  Store is unavailable  ' }), 'Store is unavailable');
  });

  it('falls back to a clean line that says nothing was charged', () => {
    assert.equal(
      paywallErrorMessage(null),
      'The purchase could not be completed. Nothing has been charged.',
    );
    assert.equal(
      paywallErrorMessage({ message: '   ' }),
      'The purchase could not be completed. Nothing has been charged.',
    );
    assert.equal(
      paywallErrorMessage(undefined),
      'The purchase could not be completed. Nothing has been charged.',
    );
  });
});
