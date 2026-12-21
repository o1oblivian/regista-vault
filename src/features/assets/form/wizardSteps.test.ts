import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues, formErrors } from './formValues';
import { errorsOnStep, firstStepWithErrors } from './wizardSteps';

describe('wizard steps', () => {
  it('keeps an empty new item off Tech and asks for a category before the price', () => {
    const values = { ...emptyFormValues(), category: '' as const, location: '', name: 'Ninja DB351' };
    const errors = formErrors(values);
    assert.equal(errors.category, 'Choose a category.');
    assert.equal(errorsOnStep(errors, 0).name, undefined);
    assert.equal(errorsOnStep(errors, 1).category, 'Choose a category.');
    assert.equal(firstStepWithErrors(errors), 1);
  });

  it('stops on the name when it is still blank', () => {
    const errors = formErrors({ ...emptyFormValues(), name: '   ', category: '' });
    assert.equal(firstStepWithErrors(errors), 0);
  });

  it('holds the price and tax step until the record is filed, and never for a blank tax line', () => {
    const base = { ...emptyFormValues(), name: 'Laptop', category: 'tech' as const, location: 'Home office', purchasePrice: '1000' };
    const unfiled = formErrors(base);
    assert.equal(errorsOnStep(unfiled, 2).recordClass, 'Choose how to file this record.');
    assert.equal(firstStepWithErrors(unfiled), 2);
    assert.equal(firstStepWithErrors(formErrors({ ...base, recordClass: 'personal' })), undefined);
  });

  it('keeps a tax rate outside 0 to 30 on the price and tax step', () => {
    const errors = formErrors({
      ...emptyFormValues(),
      name: 'Laptop',
      category: 'tech',
      location: 'Office',
      purchasePrice: '1000',
      recordClass: 'personal',
      taxRate: '40',
    });
    assert.equal(errorsOnStep(errors, 2).taxRate, 'Enter a tax rate from 0 to 30, such as 10 or 8.25.');
    assert.equal(firstStepWithErrors(errors), 2);
  });

  it('puts a bad business-use share on the price and tax step', () => {
    const errors = formErrors({ ...emptyFormValues(), name: 'Laptop', category: 'tech', location: 'Office', purchasePrice: '1000', recordClass: 'personal', taxClaimable: true, workUsePct: '' });
    assert.ok(errorsOnStep(errors, 2).workUsePct);
  });
});
