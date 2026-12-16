import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { listAssetMaintenance, saveNextServiceSchedule } from './maintenance';

const NOW = 1_800_000_000_000;

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES ('a1', 'Blender', 'Ninja', 'DB351', 'tech', 13800, '2026-01-01', '2028-01-01', '', 'Kitchen', ?, ?)`
    )
    .run(NOW, NOW);
  return { db, raw };
}

function saved(raw: ReturnType<typeof createTestDb>['raw']) {
  return raw.prepare('SELECT next_service_date AS d, next_service_time AS t FROM assets WHERE id = ?').get('a1') as {
    d: string | null;
    t: string | null;
  };
}

describe('next service date and time', () => {
  it('stores the date and time on the item and on one pending service', async () => {
    const { db, raw } = await setup();
    await saveNextServiceSchedule(db, 'a1', '2026-12-20', '14:07');
    const pending = (await listAssetMaintenance(db, 'a1')).filter((record) => !record.completedDate);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.dueDate, '2026-12-20');
    assert.equal(pending[0]?.dueTime, '14:07');
    assert.deepEqual({ ...saved(raw) }, { d: '2026-12-20', t: '14:07' });
  });

  it('uses 9:00 AM when no time is given, and replaces the same service instead of adding another', async () => {
    const { db, raw } = await setup();
    await saveNextServiceSchedule(db, 'a1', '2026-12-20');
    assert.equal(saved(raw).t, '09:00');
    await saveNextServiceSchedule(db, 'a1', '2026-12-21', '8:05');
    const pending = (await listAssetMaintenance(db, 'a1')).filter((record) => !record.completedDate);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.dueDate, '2026-12-21');
    assert.equal(pending[0]?.dueTime, '08:05');
    assert.deepEqual({ ...saved(raw) }, { d: '2026-12-21', t: '08:05' });
  });

  it('clears the schedule when the date is removed', async () => {
    const { db, raw } = await setup();
    await saveNextServiceSchedule(db, 'a1', '2026-12-20', '14:07');
    await saveNextServiceSchedule(db, 'a1', undefined);
    assert.equal((await listAssetMaintenance(db, 'a1')).filter((record) => !record.completedDate).length, 0);
    assert.deepEqual({ ...saved(raw) }, { d: null, t: null });
  });
});
