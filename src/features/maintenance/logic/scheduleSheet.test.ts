import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Asset } from '@/types/asset';

import { filterScheduleAssets, intervalFrom, showSchedulePicker } from './scheduleSheet';

const asset = (id: string, name: string) => ({ id, name }) as Asset;

describe('Schedule sheet helpers', () => {
  it('reads a blank, valid or invalid interval', () => {
    assert.equal(intervalFrom(''), undefined);
    assert.equal(intervalFrom(' 180 '), 180);
    assert.equal(intervalFrom('1'), 1);
    assert.equal(intervalFrom('3650'), 3650);
    assert.equal(intervalFrom('0'), 'bad');
    assert.equal(intervalFrom('3651'), 'bad');
    assert.equal(intervalFrom('1.5'), 'bad');
    assert.equal(intervalFrom('-5'), 'bad');
  });

  it('filters items by name and caps the picker list', () => {
    const assets = [asset('a', 'Lawn mower'), asset('b', 'Coffee machine'), asset('c', 'Ride-on mower')];
    assert.deepEqual(filterScheduleAssets(assets, 'mower').map((item) => item.id), ['a', 'c']);
    assert.deepEqual(filterScheduleAssets(assets, '  ').map((item) => item.id), ['a', 'b', 'c']);
    assert.equal(filterScheduleAssets(assets, '', 2).length, 2);
  });

  it('collapses the picker after an item is selected and opens it again for Change', () => {
    const chosen = asset('a', 'Lawn mower');
    assert.equal(showSchedulePicker(true, undefined), true);
    assert.equal(showSchedulePicker(false, undefined), true);
    assert.equal(showSchedulePicker(false, chosen), false);
    assert.equal(showSchedulePicker(true, chosen), true);
  });
});
