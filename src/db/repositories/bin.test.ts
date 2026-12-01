import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import {
  BIN_RETENTION_DAYS,
  DAY_MS,
  binDaysLeft,
  listBinnedAssets,
  listBinnedIds,
  moveToBin,
  restoreFromBin,
} from './bin';
import { listMaintenance } from './maintenance';

const NOW = 1_800_000_000_000;

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const insert = raw.prepare(
    `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
      warranty_end_date, photo_uri, location, store, created_at, updated_at)
     VALUES (?, ?, 'Brand', 'M1', 'furniture', 120000, '2026-01-01', '2028-01-01', '', 'Lounge', ?, ?, ?)`
  );
  insert.run('a1', 'Sofa', 'Freedom', NOW, NOW);
  insert.run('a2', 'Fridge', null, NOW, NOW);
  raw
    .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, 'Clean', '2027-01-01', ?)`)
    .run('m1', 'a1', NOW);
  return { db, raw };
}

describe('bin', () => {
  it('moves an item out of the live list and into the bin, and back', async () => {
    const { db, raw } = await setup();

    await moveToBin(db, 'a1', NOW + 1000);
    const live = raw.prepare('SELECT id FROM assets WHERE deleted_at IS NULL').all() as { id: string }[];
    assert.deepEqual(live.map((row) => row.id), ['a2']);

    const binned = await listBinnedAssets(db);
    assert.equal(binned.length, 1);
    assert.equal(binned[0]?.id, 'a1');
    assert.equal(binned[0]?.deletedAt, NOW + 1000);
    assert.equal(binned[0]?.store, 'Freedom');

    await restoreFromBin(db, 'a1');
    assert.equal((await listBinnedAssets(db)).length, 0);
    const restored = raw.prepare('SELECT deleted_at FROM assets WHERE id = ?').get('a1') as { deleted_at: number | null };
    assert.equal(restored.deleted_at, null);
  });

  it('keeps the original delete time when an item is binned twice', async () => {
    const { db } = await setup();
    await moveToBin(db, 'a1', NOW + 1000);
    await moveToBin(db, 'a1', NOW + 9000);
    assert.equal((await listBinnedAssets(db))[0]?.deletedAt, NOW + 1000);
  });

  it('hides the service records of a binned item and shows them again on restore', async () => {
    const { db } = await setup();
    assert.equal((await listMaintenance(db)).length, 1);

    await moveToBin(db, 'a1');
    assert.equal((await listMaintenance(db)).length, 0);

    await restoreFromBin(db, 'a1');
    assert.equal((await listMaintenance(db)).length, 1);
  });

  it('lists only items deleted before the cutoff for the purge', async () => {
    const { db } = await setup();
    await moveToBin(db, 'a1', NOW);
    await moveToBin(db, 'a2', NOW + 10 * DAY_MS);

    assert.deepEqual(await listBinnedIds(db, NOW + 5 * DAY_MS), ['a1']);
    assert.deepEqual((await listBinnedIds(db)).sort(), ['a1', 'a2']);
  });

  it('does not write a delete tombstone when an item is only binned', async () => {
    const { db, raw } = await setup();
    await moveToBin(db, 'a1');
    const tombstones = raw.prepare('SELECT COUNT(*) AS n FROM deleted_records').get() as { n: number };
    assert.equal(tombstones.n, 0);
  });

  it('counts the days left and never goes below zero', () => {
    assert.equal(binDaysLeft(NOW, NOW), BIN_RETENTION_DAYS);
    assert.equal(binDaysLeft(NOW, NOW + 10 * DAY_MS), BIN_RETENTION_DAYS - 10);
    assert.equal(binDaysLeft(NOW, NOW + 29 * DAY_MS + 1), 1);
    assert.equal(binDaysLeft(NOW, NOW + 100 * DAY_MS), 0);
  });
});
