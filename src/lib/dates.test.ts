import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addDaysIso,
  addMonthsIso,
  daysBetweenIso,
  daysUntil,
  isoDateFromToday,
  isValidIsoDate,
  parseIsoDate,
  toIsoDate,
} from './dates';

describe('dates', () => {
  it('round-trips an ISO date through local midnight without a timezone shift', () => {
    assert.equal(toIsoDate(parseIsoDate('2026-03-01')), '2026-03-01');
    assert.equal(toIsoDate(parseIsoDate('2026-12-31')), '2026-12-31');
  });

  it('rejects impossible calendar dates', () => {
    assert.equal(isValidIsoDate('2026-02-31'), false);
    assert.equal(isValidIsoDate('2026-13-01'), false);
    assert.equal(isValidIsoDate('26-01-01'), false);
    assert.equal(isValidIsoDate('2028-02-29'), true);
    assert.equal(isValidIsoDate('2027-02-29'), false);
  });

  it('adds days across month and year boundaries', () => {
    assert.equal(addDaysIso('2026-12-31', 1), '2027-01-01');
    assert.equal(addDaysIso('2026-03-01', -1), '2026-02-28');
  });

  it('clamps month arithmetic to the end of a shorter month', () => {
    assert.equal(addMonthsIso('2027-01-31', 1), '2027-02-28');
    assert.equal(addMonthsIso('2028-01-31', 1), '2028-02-29');
    assert.equal(addMonthsIso('2026-11-15', 3), '2027-02-15');
  });

  it('counts whole days between dates, negative when reversed', () => {
    assert.equal(daysBetweenIso('2026-01-01', '2026-01-31'), 30);
    assert.equal(daysBetweenIso('2026-01-31', '2026-01-01'), -30);
    assert.equal(daysBetweenIso('2026-03-01', '2026-03-01'), 0);
  });

  it('counts days from today consistently with isoDateFromToday', () => {
    assert.equal(daysUntil(isoDateFromToday(0)), 0);
    assert.equal(daysUntil(isoDateFromToday(10)), 10);
    assert.equal(daysUntil(isoDateFromToday(-4)), -4);
  });
});
