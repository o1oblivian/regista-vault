import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/sqliteTestDb';

import {
  SnapshotError,
  applySnapshot,
  parsePortableUri,
  parseSnapshot,
  portableMediaRefs,
  readSnapshot,
  toPortableUri,
} from './snapshot';

const NOW = 1_800_000_000_000;

async function freshDb() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  return { db, raw };
}

function insertAsset(raw: ReturnType<typeof createTestDb>['raw'], id: string, name: string, photo: string, at: number) {
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES (?, ?, 'Brand', 'M1', 'furniture', 120000, '2026-01-01', '2028-01-01', ?, 'Lounge', ?, ?)`
    )
    .run(id, name, photo, at, at);
}

const identity = (uri: string) => uri;

describe('portable media names', () => {
  it('turns stored file paths into portable names and back', () => {
    const local = 'file:///data/user/0/app/files/gearos/photos/m_abc.jpg';
    assert.equal(toPortableUri(local), 'media://photos/m_abc.jpg');
    assert.deepEqual(parsePortableUri('media://documents/m_1.pdf'), { folder: 'documents', file: 'm_1.pdf' });
  });

  it('leaves web addresses and unknown paths alone', () => {
    assert.equal(toPortableUri('https://example.com/a.jpg'), 'https://example.com/a.jpg');
    assert.equal(toPortableUri('file:///somewhere/else/a.jpg'), 'file:///somewhere/else/a.jpg');
    assert.equal(parsePortableUri('https://example.com/a.jpg'), null);
  });
});

describe('snapshot', () => {
  it('reads rows without item photos, so only papers are uploaded', async () => {
    const { db, raw } = await freshDb();
    insertAsset(raw, 'a1', 'Sofa', 'file:///x/gearos/photos/m_1.jpg', NOW);
    insertAsset(raw, 'a2', 'Fridge', 'https://example.com/fridge.jpg', NOW);

    const snapshot = await readSnapshot(db, NOW);
    assert.equal(snapshot.tables.assets.length, 2);
    assert.deepEqual(portableMediaRefs(snapshot), []);
    assert.ok(snapshot.tables.assets.every((row) => row.photo_uri === ''));
  });

  it('rejects files that are not backups', () => {
    assert.throws(() => parseSnapshot({ hello: 'world' }), SnapshotError);
    assert.throws(() => parseSnapshot(null), SnapshotError);
  });

  it('restores into an empty phone without photos, keeping every record', async () => {
    const source = await freshDb();
    insertAsset(source.raw, 'a1', 'Sofa', 'file:///x/gearos/photos/m_1.jpg', NOW);
    source.raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'a1', 'Clean', '2027-01-01', ?)`)
      .run(NOW);
    const snapshot = parseSnapshot(JSON.parse(JSON.stringify(await readSnapshot(source.db, NOW))));

    const target = await freshDb();
    const summary = await applySnapshot(target.db, snapshot, (uri) => uri.replace('media://', 'file:///new/gearos/'));
    assert.deepEqual(summary, { added: 2, updated: 0, skipped: 0 });

    const asset = target.raw.prepare('SELECT name, photo_uri FROM assets WHERE id = ?').get('a1') as { name: string; photo_uri: string };
    assert.equal(asset.name, 'Sofa');
    assert.equal(asset.photo_uri, '');
    assert.equal((target.raw.prepare('SELECT COUNT(*) AS n FROM maintenance_records').get() as { n: number }).n, 1);
  });

  it('only replaces a row when the backup is newer, and never deletes local rows', async () => {
    const source = await freshDb();
    insertAsset(source.raw, 'a1', 'Sofa (backup)', '', NOW + 1000);
    insertAsset(source.raw, 'a2', 'Table (backup)', '', NOW - 1000);
    const snapshot = await readSnapshot(source.db, NOW);

    const target = await freshDb();
    insertAsset(target.raw, 'a1', 'Sofa (phone)', '', NOW);
    insertAsset(target.raw, 'a2', 'Table (phone)', '', NOW);
    insertAsset(target.raw, 'a3', 'Only here', '', NOW);

    const summary = await applySnapshot(target.db, snapshot, identity);
    assert.deepEqual(summary, { added: 0, updated: 1, skipped: 1 });

    const names = (target.raw.prepare('SELECT id, name FROM assets ORDER BY id').all() as { id: string; name: string }[]).map(
      (row) => row.name
    );
    assert.deepEqual(names, ['Sofa (backup)', 'Table (phone)', 'Only here']);
  });

  it('does not bring back something deleted on this phone, nor orphan its records', async () => {
    const source = await freshDb();
    insertAsset(source.raw, 'a1', 'Sofa', '', NOW);
    source.raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'a1', 'Clean', '2027-01-01', ?)`)
      .run(NOW);
    const snapshot = await readSnapshot(source.db, NOW);

    const target = await freshDb();
    insertAsset(target.raw, 'a1', 'Sofa', '', NOW);
    target.raw.prepare('DELETE FROM assets WHERE id = ?').run('a1');

    const summary = await applySnapshot(target.db, snapshot, identity);
    assert.deepEqual(summary, { added: 0, updated: 0, skipped: 2 });
    assert.equal((target.raw.prepare('SELECT COUNT(*) AS n FROM assets').get() as { n: number }).n, 0);
  });

  it('keeps an item\'s service history when the item itself is updated from a backup', async () => {
    const source = await freshDb();
    insertAsset(source.raw, 'a1', 'Sofa (backup)', '', NOW + 5000);
    const snapshot = await readSnapshot(source.db, NOW);

    const target = await freshDb();
    insertAsset(target.raw, 'a1', 'Sofa', '', NOW);
    target.raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m9', 'a1', 'Local service', '2027-01-01', ?)`)
      .run(NOW);

    await applySnapshot(target.db, snapshot, identity);
    assert.equal((target.raw.prepare('SELECT COUNT(*) AS n FROM maintenance_records').get() as { n: number }).n, 1);
  });

  it('refuses a backup written by a newer database', async () => {
    const { db } = await freshDb();
    const snapshot = parseSnapshot({
      format: 1,
      schemaVersion: 999,
      createdAt: NOW,
      tables: { assets: [], maintenance_records: [], documents: [] },
    });
    await assert.rejects(() => applySnapshot(db, snapshot, identity), SnapshotError);
  });
});
