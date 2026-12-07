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
});
