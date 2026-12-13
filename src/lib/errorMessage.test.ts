import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { errorMessage } from './errorMessage';

describe('errorMessage', () => {
  it('uses the message of an Error', () => {
    assert.equal(errorMessage(new Error('Disk full')), 'Disk full');
    assert.equal(errorMessage(new TypeError('Bad input')), 'Bad input');
  });

  it('writes any other thrown value out as text', () => {
    assert.equal(errorMessage('plain text'), 'plain text');
    assert.equal(errorMessage(404), '404');
    assert.equal(errorMessage(null), 'null');
    assert.equal(errorMessage(undefined), 'undefined');
  });
});
