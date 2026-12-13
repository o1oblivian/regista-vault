import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { registerTabs } from './registerTabs';

describe('register tabs', () => {
  it('shows All and Luxury, and hides Work and School until something is filed there', () => {
    assert.deepEqual(
      registerTabs({ commercial: false, workCount: 0, schoolCount: 0 }).map((tab) => tab.id),
      ['all', 'luxury']
    );
  });

  it('shows Work once an item is filed as Work, without dropping All or Luxury', () => {
    assert.deepEqual(
      registerTabs({ commercial: false, workCount: 1, schoolCount: 0 }).map((tab) => tab.id),
      ['all', 'work', 'luxury']
    );
  });

  it('keeps Work on a Commercial plan even before any work item exists', () => {
    assert.equal(registerTabs({ commercial: true, workCount: 0, schoolCount: 0 }).some((tab) => tab.id === 'work'), true);
  });

  it('shows School only when a school item exists, between Work and Luxury', () => {
    assert.deepEqual(
      registerTabs({ commercial: false, workCount: 2, schoolCount: 1 }).map((tab) => tab.id),
      ['all', 'work', 'school', 'luxury']
    );
  });

  it('puts School before Luxury even when there is no Work tab', () => {
    assert.deepEqual(
      registerTabs({ commercial: false, workCount: 0, schoolCount: 3 }).map((tab) => tab.id),
      ['all', 'school', 'luxury']
    );
  });

  it('labels the tabs All, Work, School and Luxury', () => {
    assert.deepEqual(
      registerTabs({ commercial: true, workCount: 1, schoolCount: 1 }).map((tab) => tab.label),
      ['All', 'Work', 'School', 'Luxury']
    );
  });
});
