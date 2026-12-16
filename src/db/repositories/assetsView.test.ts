import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { getAssetsView, parseAssetsView, setAssetsView } from './preferences';

describe('assets view preference', () => {
  it('reads a missing choice as the list, and tiles as the grid', () => {
    assert.equal(parseAssetsView(null), 'list');
    assert.equal(parseAssetsView('list'), 'list');
    assert.equal(parseAssetsView('tiles'), 'tiles');
    assert.equal(parseAssetsView('grid'), 'list');
  });

  it('keeps the chosen layout after it is saved', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    assert.equal(await getAssetsView(db), 'list');
    await setAssetsView(db, 'tiles');
    assert.equal(await getAssetsView(db), 'tiles');
    await setAssetsView(db, 'list');
    assert.equal(await getAssetsView(db), 'list');
  });
});