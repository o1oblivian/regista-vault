import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CategorySuggestion } from '../categorySuggestions';
import { emptyFormValues, formErrors } from './formValues';
import { quickSaveCategory, quickSaveFiling, quickSaveNote, quickSaveValues } from './quickSave';

const clear: CategorySuggestion = { category: 'audio', reason: '“headphones” in the name', score: 20, best: true };
const unsure: CategorySuggestion = { category: 'tech', reason: 'maybe', score: 3, best: false };
const ALLOWED = ['audio', 'tech', 'appliances'] as const;

function scanned() {
  return { ...emptyFormValues(), name: 'WH-1000XM5', brand: 'Sony' };
}

describe('Quick Save category', () => {
  it('keeps the category the scan or the owner already chose', () => {
    assert.equal(quickSaveCategory({ category: 'tech' }, [clear], ALLOWED), 'tech');
  });

  it('uses a suggestion only when the form is clear about it', () => {
    assert.equal(quickSaveCategory({ category: '' }, [clear], ALLOWED), 'audio');
    assert.equal(quickSaveCategory({ category: '' }, [unsure], ALLOWED), undefined);
    assert.equal(quickSaveCategory({ category: '' }, [], ALLOWED), undefined);
  });

  it('is not offered for a category the plan does not file', () => {
    assert.equal(quickSaveCategory({ category: '' }, [clear], ['appliances']), undefined);
    assert.equal(quickSaveCategory({ category: 'audio' }, [], ['appliances']), undefined);
  });
});

describe('Quick Save values', () => {
  it('makes a scanned item saveable without the later steps', () => {
    const before = scanned();
    assert.ok(Object.keys(formErrors(before)).length > 0);
    const after = quickSaveValues(before, { category: 'audio', commercial: false });
    assert.deepEqual(formErrors(after), {});
    assert.equal(after.recordClass, 'personal');
    assert.equal(after.location, 'Living room');
    assert.equal(after.purchasePrice, '0');
    assert.equal(after.name, 'WH-1000XM5');
    assert.equal(after.brand, 'Sony');
  });

  it('files a Commercial plan into Work', () => {
    assert.equal(quickSaveValues(scanned(), { category: 'tech', commercial: true }).recordClass, 'work');
  });

  it('never overwrites what was already filled in', () => {
    const filled = { ...scanned(), recordClass: 'school' as const, location: 'Study', purchasePrice: '349.95' };
    const after = quickSaveValues(filled, { category: 'audio', commercial: false });
    assert.equal(after.recordClass, 'school');
    assert.equal(after.location, 'Study');
    assert.equal(after.purchasePrice, '349.95');
  });

  it('files into the class already chosen, else Work on a Commercial plan, else Personal', () => {
    assert.equal(quickSaveFiling({ recordClass: 'school' }, false), 'school');
    assert.equal(quickSaveFiling({ recordClass: 'school' }, true), 'school');
    assert.equal(quickSaveFiling({ recordClass: '' }, true), 'work');
    assert.equal(quickSaveFiling({ recordClass: '' }, false), 'personal');
  });

  it('says what it fills in, and sends the price and receipt to the next screen', () => {
    assert.match(quickSaveNote('personal'), /Personal/);
    assert.match(quickSaveNote('work'), /Work/);
    assert.match(quickSaveNote('school'), /School/);
    assert.match(quickSaveNote('personal'), /no price yet/);
    assert.match(quickSaveNote('personal'), /price and receipt next/);
  });
});
