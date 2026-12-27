import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WORK_SPEC } from '@/domain/assets/workRecord';
import { isMacKey, looksNetworked, macInMoreDetails } from '@/features/assets/categoryFields';
import { applyRegistryType } from '@/features/registry/applyType';
import { findType } from '@/features/registry/registry';

import { hasScheduleSpecs, isSecondaryFieldKey, shouldShowMoreDetails, showsTaxClaimFields, warrantyAdvancedOpen } from './fieldGates';
import { emptyFormValues, newSpecRow } from './formValues';

describe('clean form defaults', () => {
  it('starts blank, with no sample values, demo names or business register rows', () => {
    const values = emptyFormValues();
    const text = JSON.stringify(values);
    for (const demo of ['AT-' + '0142', ['Alex', 'Chen'].join(' '), ['Workshop', 'Alex', 'Chen'].join(', '), ['12', '345', '678', '901'].join(' '), 'INV-' + '1044']) {
      assert.equal(text.includes(demo), false, demo);
    }
    assert.equal(values.maintenanceIntervalDays, '');
    assert.equal(values.nextServiceDate, '');
    assert.equal(values.serviceNotes, '');
    assert.deepEqual(
      values.specs.map((row) => ({ key: row.key, value: row.value })),
      [{ key: '', value: '' }]
    );
    for (const key of Object.values(WORK_SPEC)) {
      assert.equal(values.specs.some((row) => row.key === key), false, key);
    }
  });

  it('does not prefill calibration, inspection or business register specs from a consumer type', () => {
    const values = applyRegistryType(emptyFormValues(), findType('fridge')!);
    for (const key of [WORK_SPEC.calibrationEvery, WORK_SPEC.calibrationDue, WORK_SPEC.inspectionEvery, WORK_SPEC.inspectionDue, WORK_SPEC.assetTag]) {
      assert.equal(values.specs.some((row) => row.key === key), false, key);
    }
    assert.equal(values.specs.every((row) => row.value === ''), true);
  });
});

describe('form field gating', () => {
  it('keeps secondary category details behind More details unless they hold a value or confirmed autofill', () => {
    assert.equal(isSecondaryFieldKey('Colour'), true);
    assert.equal(isSecondaryFieldKey('Size'), true);
    assert.equal(isSecondaryFieldKey('Material'), true);
    assert.equal(isSecondaryFieldKey('Compatible with'), true);
    assert.equal(isSecondaryFieldKey('Storage'), false);

    assert.equal(shouldShowMoreDetails({ specs: [newSpecRow()] }), false);
    assert.equal(shouldShowMoreDetails({ specs: [newSpecRow('Colour', 'Black')] }), true);
    assert.equal(shouldShowMoreDetails({ specs: [newSpecRow('Material', '')] }), false);
    assert.equal(shouldShowMoreDetails({ specs: [], filled: [{ key: 'colour' }] }), true);
    assert.equal(shouldShowMoreDetails({ specs: [], filled: [{ key: 'compatibleWith', inferred: true }] }), false);
  });

  it('shows tax claim controls only for Work / School or a record already marked claimable', () => {
    const base = { recordClass: '' as const, taxClaimable: false };
    assert.equal(showsTaxClaimFields(base), false);
    assert.equal(showsTaxClaimFields({ ...base, recordClass: 'personal' }), false);
    assert.equal(showsTaxClaimFields({ ...base, recordClass: 'personal', taxClaimable: true }), true);
    assert.equal(showsTaxClaimFields({ ...base, recordClass: 'work' }), true);
    assert.equal(showsTaxClaimFields({ ...base, recordClass: 'school' }), true);
  });

  it('opens warranty extras only when they hold something, and keeps calibration cadence for Work records', () => {
    const values = emptyFormValues();
    assert.equal(warrantyAdvancedOpen(values), false);
    assert.equal(warrantyAdvancedOpen({ ...values, warrantyProvider: 'Samsung' }), true);
    assert.equal(warrantyAdvancedOpen({ ...values, extendedWarranty: true }), true);
    const calibrated = [newSpecRow(WORK_SPEC.calibrationEvery, '365')];
    assert.equal(hasScheduleSpecs(calibrated), true);
    assert.equal(warrantyAdvancedOpen({ ...values, recordClass: 'work', specs: calibrated }), true);
    assert.equal(warrantyAdvancedOpen({ ...values, recordClass: 'personal', specs: calibrated }), false);
  });

  it('shows MAC address only for networked items', () => {
    assert.equal(isMacKey('MAC address'), true);
    assert.equal(isMacKey('IMEI'), false);
    assert.equal(looksNetworked('it', ''), true);
    assert.equal(looksNetworked('electronics', 'phone', 'Samsung Galaxy S25 Ultra'), true);
    assert.equal(looksNetworked('electronics', '', 'HDMI cable 2m'), false);
    assert.equal(looksNetworked('', 'laptop', ''), true);
    assert.equal(looksNetworked('accessories', '', 'USB-C cable'), false);
  });

  it('keeps MAC address behind More details for phones unless a value is already saved', () => {
    assert.equal(macInMoreDetails(true, false), true);
    assert.equal(macInMoreDetails(true, true), false);
    assert.equal(macInMoreDetails(false, false), false);
    assert.equal(macInMoreDetails(false, true), false);
  });
});
