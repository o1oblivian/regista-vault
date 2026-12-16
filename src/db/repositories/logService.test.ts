import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addDaysIso } from '@/lib/dates';
import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import {
  applyScheduledService,
  completeMaintenance,
  lastServiceDates,
  listAssetMaintenance,
  logServiceEntry,
  scheduleMaintenance,
  syncWorkSchedules,
} from './maintenance';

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

  it('books nothing next when asked to, even on an item with a service interval', async () => {
    const { db } = await setup(90);
    await logServiceEntry(db, 'a1', { title: 'Service', date: '2026-10-01', nextDueInDays: null });
    const records = await listAssetMaintenance(db, 'a1');
    assert.equal(records.filter((r) => !r.completedDate).length, 0);
    assert.equal(records.filter((r) => r.completedDate).length, 1);
  });

  it('moves a pending record with the same title instead of duplicating it', async () => {
    const { db } = await setup(null);
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-01-01', nextDueInDays: 100 });
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-06-01', nextDueInDays: 100 });
    const pending = (await listAssetMaintenance(db, 'a1')).filter((r) => !r.completedDate);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.dueDate, '2026-09-09');
  });

  it('clears the pending reminder for the same work when no next one is booked', async () => {
    const { db, raw } = await setup(null);
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-01-01', nextDueInDays: 30 });
    await logServiceEntry(db, 'a1', { title: 'Inspection', date: '2026-01-02', nextDueInDays: 60 });
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-02-05' });
    const pending = (await listAssetMaintenance(db, 'a1')).filter((r) => !r.completedDate);
    // Calibration was done and nothing new was booked, so its reminder is gone. Inspection is untouched.
    assert.deepEqual(pending.map((r) => r.title), ['Inspection']);
    const asset = raw.prepare('SELECT next_service_date AS d FROM assets WHERE id = ?').get('a1') as { d: string };
    assert.equal(asset.d, '2026-03-03');
  });

  it('treats a logged service as the routine service reminder being done', async () => {
    const { db, raw } = await setup(null);
    raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'a1', 'Routine service', '2026-02-01', ?)`)
      .run(NOW);
    await logServiceEntry(db, 'a1', { title: 'Service', date: '2026-03-01' });
    assert.equal((await listAssetMaintenance(db, 'a1')).filter((r) => !r.completedDate).length, 0);

    raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m2', 'a1', 'Routine service', '2026-04-01', ?)`)
      .run(NOW);
    await logServiceEntry(db, 'a1', { title: 'Service', date: '2026-04-02', nextDueInDays: 90 });
    const pending = (await listAssetMaintenance(db, 'a1')).filter((r) => !r.completedDate);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.dueDate, '2026-07-01');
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

  it('books the next calibration from the interval on the item when no days are entered', async () => {
    const { db, raw } = await setup(null);
    raw.prepare('UPDATE assets SET specs_json = ? WHERE id = ?').run(JSON.stringify({ 'Calibration every': '90' }), 'a1');
    await logServiceEntry(db, 'a1', { title: 'Calibration', date: '2026-01-01' });
    assert.equal((await listAssetMaintenance(db, 'a1')).find((record) => !record.completedDate)?.dueDate, '2026-04-01');
  });

  it('keeps calibration and inspection beside the routine service, including on a home item', async () => {
    const { db } = await setup(null);
    await applyScheduledService(db, 'a1', '2026-12-01');
    await syncWorkSchedules(db, 'a1', 'work', { 'Calibration due': '2026-06-01', 'Inspection due': '2026-08-01' });
    await syncWorkSchedules(db, 'a1', 'work', {});
    const titles = (await listAssetMaintenance(db, 'a1'))
      .filter((record) => !record.completedDate)
      .map((record) => `${record.title} ${record.dueDate}`)
      .sort();
    assert.deepEqual(titles, ['Calibration 2026-06-01', 'Inspection 2026-08-01', 'Routine service 2026-12-01']);
    await syncWorkSchedules(db, 'a1', 'personal', {});
    const left = (await listAssetMaintenance(db, 'a1')).filter((record) => !record.completedDate);
    assert.deepEqual(
      left.map((record) => record.title).sort(),
      ['Calibration', 'Inspection', 'Routine service']
    );
  });

  it('schedules a safety inspection and completes it from that task’s own interval', async () => {
    const { db } = await setup(365);
    await scheduleMaintenance(db, 'a1', { title: 'Inspection', dueDate: '2026-06-01', dueTime: '09:00', intervalDays: 180 });
    const pending = (await listAssetMaintenance(db, 'a1')).find((record) => !record.completedDate);
    assert.equal(pending?.title, 'Inspection');
    assert.equal(pending?.intervalDays, 180);
    await completeMaintenance(db, pending!.id, {
      completedDate: '2026-06-02',
      provider: ' Northside ',
      notes: ' Passed ',
      cost: 40,
    });
    const records = await listAssetMaintenance(db, 'a1');
    const done = records.find((record) => record.completedDate);
    const next = records.find((record) => !record.completedDate);
    assert.equal(done?.provider, 'Northside');
    assert.equal(done?.notes, 'Passed');
    assert.equal(done?.cost, 40);
    assert.equal(next?.dueDate, addDaysIso('2026-06-02', 180));
    assert.equal(next?.intervalDays, 180);
    await assert.rejects(
      () => completeMaintenance(db, next!.id, { completedDate: '2099-01-01' }),
      /earlier day/
    );
  });

  it('rejects an empty title and an unknown item without writing anything', async () => {
    const { db } = await setup(null);
    await assert.rejects(() => logServiceEntry(db, 'a1', { title: '  ' }), /Say what was done/);
    await assert.rejects(() => logServiceEntry(db, 'missing', { title: 'Service' }), /Item not found/);
    assert.equal((await listAssetMaintenance(db, 'a1')).length, 0);
  });
});
