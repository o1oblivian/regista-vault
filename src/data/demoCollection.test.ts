import assert from 'node:assert/strict';
import test from 'node:test';

import { ASSET_CATEGORIES } from '@/types/asset';

import { DEMO_DOC_KINDS, DEMO_ITEMS } from './demoCollection';

test('the demo collection has an item in every category', () => {
  const covered = new Set(DEMO_ITEMS.map((item) => item.category));
  for (const category of ASSET_CATEGORIES) assert.ok(covered.has(category), `no demo item in ${category}`);
});

test('demo ids are unique and removable by prefix', () => {
  const ids = DEMO_ITEMS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(id.startsWith('demo-'));
});

test('demo documents use known letters and purchase dates are valid', () => {
  for (const item of DEMO_ITEMS) {
    for (const letter of item.docs) assert.ok(DEMO_DOC_KINDS[letter], `${item.id}: unknown document ${letter}`);
    assert.match(item.bought, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('the demo collection shows every record state, including the gaps', () => {
  const work = DEMO_ITEMS.filter((item) => item.recordClass === 'work');
  assert.ok(work.some((item) => item.docs.includes('r')), 'work item with receipt');
  assert.ok(work.some((item) => !item.docs.includes('r')), 'work item without receipt');
  assert.ok(work.some((item) => item.gst), 'work item with GST entered');
  assert.ok(work.some((item) => !item.gst), 'work item without GST');
  assert.ok(work.some((item) => (item.workUse ?? 100) < 100), 'part-work item');
  assert.ok(DEMO_ITEMS.some((item) => item.recordClass === 'personal'));
  assert.ok(DEMO_ITEMS.some((item) => item.recordClass === 'collectible'));
  assert.ok(DEMO_ITEMS.some((item) => item.recordClass === undefined), 'unfiled item');
  assert.ok(DEMO_ITEMS.some((item) => (item.service?.dueIn ?? 1) < 0), 'overdue service');
});
