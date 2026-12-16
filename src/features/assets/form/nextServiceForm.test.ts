import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues, toAssetInput } from './formValues';

function ready() {
  return {
    ...emptyFormValues(),
    name: 'Blender',
    category: 'tech' as const,
    location: 'Kitchen',
    purchasePrice: '138',
    recordClass: 'personal' as const,
  };
}

describe('next service on the item form', () => {
  it('saves the date and 9:00 AM when the time was left alone', () => {
    const result = toAssetInput({ ...ready(), nextServiceDate: '2026-12-20' });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.input.nextServiceDate, '2026-12-20');
    assert.equal(result.input.nextServiceTime, '09:00');
  });

  it('saves the exact time the owner picked', () => {
    const result = toAssetInput({ ...ready(), nextServiceDate: '2026-12-20', nextServiceTime: '14:07' });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.input.nextServiceTime, '14:07');
  });

  it('drops the time when the date is cleared', () => {
    const result = toAssetInput({ ...ready(), nextServiceDate: '', nextServiceTime: '14:07' });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.input.nextServiceDate, undefined);
    assert.equal(result.input.nextServiceTime, undefined);
  });
});
