import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { saveLocationNote } from './saveLocation';

describe('save location note', () => {
  it('says phone only when nobody is signed in, and points to Settings when sign-in exists', () => {
    assert.equal(
      saveLocationNote({ signedIn: false, accountsAvailable: true }),
      'Saved on this phone only. Sign in from Settings to back it up.'
    );
    assert.equal(saveLocationNote({ signedIn: false, accountsAvailable: false }), 'Saved on this phone only.');
  });

  it('does not promise a cloud copy while signed out', () => {
    const note = saveLocationNote({ signedIn: false, accountsAvailable: true });
    assert.match(note, /phone only/);
    assert.doesNotMatch(note, /backed up to your account/);
  });

  it('backs a signed-in item up without waiting for live sync', () => {
    assert.equal(
      saveLocationNote({ signedIn: true, accountsAvailable: true }),
      'Saved on this phone. It is backed up to your account.'
    );
  });
});
