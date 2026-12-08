import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { lastServiceDates, listAssetMaintenance, logServiceEntry } from './maintenance';

const NOW = 1_800_000_000_000;

async function setup(intervalDays: number | null) {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, maintenance_interval_days, created_at, updated_at)
       VALUES ('a1', 'Laser level', 'Bosch', 'GLL3', 'trades', 90000, '2026-01-01', '2028-01-01', '', 'Ute', ?, ?, ?)`
    )
    .run(intervalDays, NOW, NOW);
  return { db, raw };
}

describe('logServiceEntry', () => {
  it('records completed work and books the next one from the entered days', async () => {
    const { db, raw } = await setup(null);
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-10-01', cost: 120.5, notes: ' Checked to spec ', nextDueInDays: 365 });

    const records = await listAssetMaintenance(db, 'a1');
    const done = records.find((r) => r.completedDate);
    const pending = records.find((r) => !r.completedDate);
    assert.equal(done?.title, 'Calibration');
    assert.equal(done?.completedDate, '2026-10-01');
    assert.equal(done?.cost, 120.5);
    assert.equal(done?.notes, 'Checked to spec');
    assert.equal(pending?.dueDate, '2027-10-01');
    const asset = raw.prepare('SELECT next_service_date AS d FROM assets WHERE id = ?').get('a1') as { d: string };
    assert.equal(asset.d, '2027-10-01');
  });

  it('books next due today when zero days are entered', async () => {
    const { db } = await setup(null);
    await logServiceEntry(db, 'a1', { title: 'Service', date: '2026-10-01', nextDueInDays: 0 });
    assert.equal((await listAssetMaintenance(db, 'a1')).find((r) => !r.completedDate)?.dueDate, '2026-10-01');
  });

  it('uses the item interval when no days are entered, and books nothing when there is none', async () => {
    const withInterval = await setup(90);
    await logServiceEntry(withInterval.db, 'a1', { title: 'Service', date: '2026-10-01' });
    assert.equal((await listAssetMaintenance(withInterval.db, 'a1')).find((r) => !r.completedDate)?.dueDate, '2026-12-30');

    const without = await setup(null);
    await logServiceEntry(without.db, 'a1', { title: 'Repair', date: '2026-10-01' });
    assert.equal((await listAssetMaintenance(without.db, 'a1')).filter((r) => !r.completedDate).length, 0);
  });

  it('moves a pending record with the same title instead of duplicating it', async () => {
    const { db } = await setup(null);
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-01-01', nextDueInDays: 100 });
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-06-01', nextDueInDays: 100 });
    const pending = (await listAssetMaintenance(db, 'a1')).filter((r) => !r.completedDate);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.dueDate, '2026-09-09');
  });

  it('reports the latest completed work per item', async () => {
    const { db } = await setup(null);
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-03-01' });
    await logServiceEntry(db, 'a1', { title: 'Service', date: '2026-08-15' });
    const found = await lastServiceDates(db, ['a1', 'nope']);
    assert.equal(found.get('a1'), '2026-08-15');
    assert.equal(found.has('nope'), false);
    assert.equal((await lastServiceDates(db, [])).size, 0);
  });

  it('rejects an empty title and an unknown item without writing anything', async () => {
    const { db } = await setup(null);
    await assert.rejects(() => logServiceEntry(db, 'a1', { title: '  ' }), /Say what was done/);
    await assert.rejects(() => logServiceEntry(db, 'missing', { title: 'Service' }), /Item not found/);
    assert.equal((await listAssetMaintenance(db, 'a1')).length, 0);
  });
});
