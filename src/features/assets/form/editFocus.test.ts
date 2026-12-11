import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { editFocusOpens, editItemParams, focusForProofPrompt, focusesText, parseEditFocus } from './editFocus';

describe('parseEditFocus', () => {
  it('keeps a known field key', () => {
    assert.equal(parseEditFocus('notes'), 'notes');
    assert.equal(parseEditFocus('warrantyProvider'), 'warrantyProvider');
    assert.equal(parseEditFocus(['price']), 'price');
  });

  it('drops a missing or unknown key so Edit item stays at the top', () => {
    assert.equal(parseEditFocus(undefined), undefined);
    assert.equal(parseEditFocus(''), undefined);
    assert.equal(parseEditFocus('categorySelector'), undefined);
    assert.equal(parseEditFocus(['nope']), undefined);
  });
});

describe('edit focus targets', () => {
  it('opens the section that holds the field', () => {
    assert.deepEqual(editFocusOpens('serialNumber'), { identity: true, warranty: false, service: false, tax: false });
    assert.deepEqual(editFocusOpens('warrantyProvider'), { identity: false, warranty: true, service: false, tax: false });
    assert.deepEqual(editFocusOpens('notes'), { identity: false, warranty: false, service: true, tax: false });
    assert.deepEqual(editFocusOpens('tax'), { identity: false, warranty: false, service: false, tax: true });
    assert.deepEqual(editFocusOpens(undefined), { identity: false, warranty: false, service: false, tax: false });
  });

  it('focuses a text input except for the category chips', () => {
    assert.equal(focusesText('notes'), true);
    assert.equal(focusesText('warrantyProvider'), true);
    assert.equal(focusesText('category'), false);
  });

  it('sends the warranty prompt to the provider field and the serial prompt to the serial field', () => {
    assert.equal(focusForProofPrompt('provider'), 'warrantyProvider');
    assert.equal(editFocusOpens(focusForProofPrompt('provider')).service, false);
    assert.equal(focusForProofPrompt('serial'), 'serialNumber');
  });

  it('omits the focus param when a row has no target', () => {
    assert.deepEqual(editItemParams('seed-rolex-submariner'), { id: 'seed-rolex-submariner' });
    assert.deepEqual(editItemParams('seed-rolex-submariner', 'notes'), {
      id: 'seed-rolex-submariner',
      focus: 'notes',
    });
  });
});
