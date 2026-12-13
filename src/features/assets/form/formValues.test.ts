import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues, firstErrorMessage, formErrors, purchaseDatePatch, usesBusinessShare } from './formValues';

describe('purchaseDatePatch', () => {
  it('moves a standard-term warranty end date along with the purchase date', () => {
    const patch = purchaseDatePatch({ purchaseDate: '2026-01-10', warrantyEndDate: '2027-01-10' }, '2026-03-05');
    assert.deepEqual(patch, { purchaseDate: '2026-03-05', warrantyEndDate: '2027-03-05' });
  });

  it('keeps the same term whichever standard term it is', () => {
    const patch = purchaseDatePatch({ purchaseDate: '2026-01-10', warrantyEndDate: '2029-01-10' }, '2025-06-01');
    assert.deepEqual(patch, { purchaseDate: '2025-06-01', warrantyEndDate: '2028-06-01' });
  });

  it('leaves an end date the owner chose, because it is not a standard term after the old date', () => {
    const patch = purchaseDatePatch({ purchaseDate: '2026-01-10', warrantyEndDate: '2027-05-20' }, '2026-03-05');
    assert.deepEqual(patch, { purchaseDate: '2026-03-05', warrantyEndDate: '2027-05-20' });
  });

  it('changes only the purchase date while either date is not a complete date', () => {
    assert.deepEqual(purchaseDatePatch({ purchaseDate: '2026-01-10', warrantyEndDate: '' }, '2026-03-05'), {
      purchaseDate: '2026-03-05',
      warrantyEndDate: '',
    });
    assert.deepEqual(purchaseDatePatch({ purchaseDate: '2026-01-10', warrantyEndDate: '2027-01-10' }, ''), {
      purchaseDate: '',
      warrantyEndDate: '2027-01-10',
    });
  });

  it('follows the default a new item starts with', () => {
    const values = emptyFormValues();
    const patch = purchaseDatePatch(values, '2020-02-29');
    assert.equal(patch.purchaseDate, '2020-02-29');
    assert.equal(patch.warrantyEndDate, '2021-02-28');
  });
});

describe('firstErrorMessage', () => {
  it('is undefined when nothing is wrong', () => {
    assert.equal(firstErrorMessage({}), undefined);
    assert.equal(firstErrorMessage({ name: undefined, location: '' }), undefined);
  });

  it('is the first problem found, in the order the checks run', () => {
    const errors = formErrors(emptyFormValues());
    assert.equal(firstErrorMessage(errors), 'Enter a name.');
    assert.equal(firstErrorMessage({ ...errors, name: undefined }), 'Choose a category.');
  });
});

describe('share of use', () => {
  const values = (overrides: Partial<ReturnType<typeof emptyFormValues>>) => ({ ...emptyFormValues(), ...overrides });

  it('is asked for on a Work record and on a School / Kids record, claimable or not', () => {
    assert.equal(usesBusinessShare(values({ recordClass: 'work' })), true);
    assert.equal(usesBusinessShare(values({ recordClass: 'school' })), true);
    assert.equal(usesBusinessShare(values({ recordClass: 'school', taxClaimable: true })), true);
  });

  it('is asked for on any other record only when the owner marks it claimable', () => {
    for (const recordClass of ['personal', 'collectible', ''] as const) {
      assert.equal(usesBusinessShare(values({ recordClass })), false, recordClass);
      assert.equal(usesBusinessShare(values({ recordClass, taxClaimable: true })), true, recordClass);
    }
  });

  it('must be a whole number from 1 to 100 on a School / Kids record, exactly as on a Work one', () => {
    for (const recordClass of ['work', 'school'] as const) {
      for (const bad of ['0', '101', '', 'abc', '7.5']) {
        assert.equal(formErrors(values({ recordClass, workUsePct: bad })).workUsePct, 'Enter a whole number from 1 to 100.', `${recordClass} ${bad}`);
      }
      for (const good of ['1', '60', '100', ' 100% ']) {
        assert.equal(formErrors(values({ recordClass, workUsePct: good })).workUsePct, undefined, `${recordClass} ${good}`);
      }
    }
  });

  it('is not checked on a Personal record that is not marked claimable', () => {
    assert.equal(formErrors(values({ recordClass: 'personal', workUsePct: 'abc' })).workUsePct, undefined);
  });
});
