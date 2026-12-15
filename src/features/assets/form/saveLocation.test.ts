import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { saveLocationNote } from './saveLocation';

describe('save location note', () => {
  it('says phone only when nobody is signed in, and points to Settings when sign-in exists', () => {
    assert.equal(
      saveLocationNote({ signedIn: false, accountsAvailable: true, autoSync: true }),
      'Saved on this phone only. Sign in from Settings to back it up.'
    );
    assert.equal(
      saveLocationNote({ signedIn: false, accountsAvailable: false, autoSync: true }),
      'Saved on this phone only.'
    );
  });

  it('does not promise a cloud copy while signed out, whatever the Auto sync switch says', () => {
    for (const autoSync of [true, false, undefined]) {
      const note = saveLocationNote({ signedIn: false, accountsAvailable: true, autoSync });
      assert.match(note, /phone only/);
      assert.doesNotMatch(note, /copies it to your account/);
    }
  });

  it('says Auto sync copies it when signed in and the switch is on or not yet read', () => {
    for (const autoSync of [true, undefined]) {
      assert.match(saveLocationNote({ signedIn: true, accountsAvailable: true, autoSync }), /Auto sync then copies it to your account/);
    }
  });

  it('says it is not backed up when signed in with Auto sync off', () => {
    const note = saveLocationNote({ signedIn: true, accountsAvailable: true, autoSync: false });
    assert.match(note, /Auto sync is off/);
    assert.match(note, /not backed up/);
  });
});
