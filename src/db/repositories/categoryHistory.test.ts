import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { brandCategoryHistory } from './categoryHistory';

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const asset = (id: string, brand: string, category: string, extra: { deleted?: boolean; owner?: string | null } = {}) =>
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at, owner_id, deleted_at)
         VALUES (?, 'Thing', ?, 'M1', ?, 1000, '2026-01-01', '2028-01-01', '', 'Home', 5000, 5000, ?, ?)`
      )
      .run(id, brand, category, extra.owner ?? null, extra.deleted ? 6000 : null);
  return { db, asset };
}

describe('brand category history', () => {
  it('counts the owner\'s items of a brand by category, ignoring case and spacing', async () => {
    const { db, asset } = await setup();
    asset('a1', 'Yeti', 'outdoor');
    asset('a2', ' yeti ', 'outdoor');
    asset('a3', 'YETI', 'accessories');
    asset('a4', 'Sony', 'audio');
    assert.deepEqual(await brandCategoryHistory(db, 'Yeti'), { outdoor: 2, accessories: 1 });
    assert.deepEqual(await brandCategoryHistory(db, 'sony'), { audio: 1 });
  });

  it('leaves out the sample collection, the bin, the item being edited and other accounts', async () => {
    const { db, asset } = await setup();
    asset('demo-1', 'Yeti', 'outdoor');
    asset('seed-1', 'Yeti', 'outdoor');
    asset('a1', 'Yeti', 'outdoor', { deleted: true });
    asset('a2', 'Yeti', 'accessories');
    asset('a3', 'Yeti', 'outdoor', { owner: 'someone-else@example.com' });
    asset('a4', 'Yeti', 'bags');
    assert.deepEqual(await brandCategoryHistory(db, 'Yeti', 'a4'), { accessories: 1 });
  });

  it('has nothing to say about a blank or one-letter brand, or a brand never filed', async () => {
    const { db, asset } = await setup();
    asset('a1', 'X', 'tech');
    assert.deepEqual(await brandCategoryHistory(db, ''), {});
    assert.deepEqual(await brandCategoryHistory(db, ' '), {});
    assert.deepEqual(await brandCategoryHistory(db, 'X'), {});
    assert.deepEqual(await brandCategoryHistory(db, 'Nobody'), {});
  });
});
