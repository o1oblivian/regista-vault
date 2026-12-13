import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addMonths, lastCalendarYear, monthCells, weekStart, weekdayHeaders, yearBlock } from './calendar';

describe('calendar', () => {
  it('builds a Monday-first December 2026, with the 6th on Sunday', () => {
    const cells = monthCells(2026, 11, 1);
    // One cell of November to line up the 1st (a Tuesday), 31 days, then four of January to finish the week.
    assert.equal(cells.length, 35);
    assert.equal(cells[0]?.iso, '2026-11-30');
    assert.equal(cells[0]?.inMonth, false);
    assert.equal(cells[6]?.iso, '2026-12-06');
    assert.equal(cells[6]?.inMonth, true);
    assert.equal(cells.filter((cell) => cell.inMonth).length, 31);
  });

  it('builds a Sunday-first December 2026 starting on the 29th of November', () => {
    const cells = monthCells(2026, 11, 0);
    assert.equal(cells[0]?.iso, '2026-11-29');
    assert.equal(cells.filter((cell) => cell.inMonth).length, 31);
  });

  it('keeps the leap day inside February', () => {
    const leap = monthCells(2028, 1, 1);
    const common = monthCells(2027, 1, 1);
    assert.equal(leap.filter((cell) => cell.inMonth).length, 29);
    assert.equal(leap.some((cell) => cell.iso === '2028-02-29' && cell.inMonth), true);
    assert.equal(common.filter((cell) => cell.inMonth).length, 28);
    assert.equal(common.some((cell) => cell.iso === '2027-02-29'), false);
  });

  it('only has the weeks the month needs, and never a week of other months', () => {
    // 28 days that start on the first column: exactly four weeks, nothing from March or January.
    const february = monthCells(2027, 1, 1);
    assert.equal(february.length, 28);
    assert.equal(february.every((cell) => cell.inMonth), true);
    // A 31-day month that starts on the last column needs six weeks.
    const six = monthCells(2026, 2, 1);
    assert.equal(six.length, 42);
    assert.equal(six.filter((cell) => cell.inMonth).length, 31);
    // Every month of several years: whole weeks, the month's days once each, and a month never gets a spare week.
    for (let year = 2024; year <= 2030; year += 1) {
      for (let month = 0; month < 12; month += 1) {
        for (const start of [0, 1]) {
          const cells = monthCells(year, month, start);
          const days = new Date(year, month + 1, 0).getDate();
          assert.equal(cells.length % 7, 0);
          assert.equal(cells.filter((cell) => cell.inMonth).length, days, `${year}-${month}`);
          assert.equal(cells.slice(-7).some((cell) => cell.inMonth), true, `${year}-${month} last week`);
          assert.equal(cells.slice(0, 7).some((cell) => cell.inMonth), true, `${year}-${month} first week`);
        }
      }
    }
  });

  it('steps months across the year boundary', () => {
    assert.deepEqual(addMonths(2026, 11, 1), { year: 2027, monthIndex: 0 });
    assert.deepEqual(addMonths(2026, 0, -1), { year: 2025, monthIndex: 11 });
  });

  it('pages years in blocks of twelve inside the allowed range', () => {
    assert.equal(lastCalendarYear(new Date(2026, 11, 6)), 2056);
    const page = yearBlock(2026, 1920, 2056);
    assert.deepEqual(page[0], 2016);
    assert.equal(page.includes(2026), true);
    assert.equal(page.length, 12);
    assert.equal(yearBlock(1920, 1920, 2056)[0], 1920);
    const last = yearBlock(2056, 1920, 2056);
    assert.equal(last.includes(2056), true);
    assert.equal(last.every((year) => year <= 2056), true);
  });

  it('rotates weekday labels and follows the locale week start', () => {
    assert.equal(weekdayHeaders(1)[0]?.name, 'Monday');
    assert.equal(weekdayHeaders(0)[0]?.name, 'Sunday');
    assert.equal(weekdayHeaders(1)[6]?.name, 'Sunday');
    assert.equal(weekStart('en-AU'), 1);
    assert.equal(weekStart('en-US'), 0);
  });
});
