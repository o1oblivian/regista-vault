import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { keptWithItem } from './keptWithItem';

describe('the note after the first save', () => {
  it('names the record pack and a backup that includes the photos and papers', () => {
    const note = keptWithItem(true);
    assert.equal(note.lines.length, 2);
    assert.match(note.lines[0].body, /insurer, or for a buyer/);
    assert.match(note.lines[1].body, /Back up now, in Settings/);
    assert.match(note.lines[1].body, /Photos, receipts and warranties/);
    assert.doesNotMatch(note.lines[1].body, /Sign in/);
  });

  it('points a signed-out phone at sign-in before the backup', () => {
    assert.match(keptWithItem(false).lines[1].body, /Sign in, then Back up now/);
  });
});
