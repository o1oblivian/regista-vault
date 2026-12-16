import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/sqliteTestDb';

import {
  SnapshotError,
  applySnapshot,
  cloudMediaName,
  parsePortableUri,
  parseSnapshot,
  portableMediaRefs,
  readSnapshot,
  toPortableUri,
  withCloudMediaNames,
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

describe('cloud media names', () => {
  it('turns item, receipt and warranty photos into jpeg and leaves papers alone', async () => {
    assert.equal(cloudMediaName('m_1.HEIC'), 'm_1.jpg');
    assert.equal(cloudMediaName('m_2.png'), 'm_2.jpg');
    assert.equal(cloudMediaName('warranty.pdf'), 'warranty.pdf');

    const { db, raw } = await freshDb();
    insertAsset(raw, 'a1', 'Sofa', 'file:///x/gearos/photos/m_item.HEIC', NOW);
    raw.prepare(`UPDATE assets SET receipt_uri = ? WHERE id = 'a1'`).run('file:///x/gearos/receipts/m_receipt.heic');
    const snapshot = await readSnapshot(db, NOW);
    const cloud = withCloudMediaNames(
      snapshot,
      new Map([
        ['media://photos/m_item.HEIC', 'media://photos/m_item.jpg'],
        ['media://receipts/m_receipt.heic', 'media://receipts/m_receipt.jpg'],
      ])
    );
    assert.equal(cloud.tables.assets[0]?.photo_uri, 'media://photos/m_item.jpg');
    assert.equal(cloud.tables.assets[0]?.receipt_uri, 'media://receipts/m_receipt.jpg');
  });
});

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
  it('keeps category, warranty and custom fields with the item', async () => {
    const { db, raw } = await freshDb();
    insertAsset(raw, 'a1', 'Bleu', '', NOW);
    raw
      .prepare(`UPDATE assets SET category = 'fragrance', warranty_end_date = '2029-06-01', specs_json = ? WHERE id = 'a1'`)
      .run('{"size":"100ml"}');
    const row = (await readSnapshot(db, NOW)).tables.assets[0];
    assert.equal(row?.category, 'fragrance');
    assert.equal(row?.warranty_end_date, '2029-06-01');
    assert.equal(row?.specs_json, '{"size":"100ml"}');
  });

  it('includes the cover, the extra photos and every document on the item', async () => {
    const { db, raw } = await freshDb();
    insertAsset(raw, 'a1', 'Sofa', 'file:///x/gearos/photos/m_1.jpg', NOW);
    insertAsset(raw, 'a2', 'Fridge', 'https://example.com/fridge.jpg', NOW);
    raw
      .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p1', 'a1', 'file:///x/gearos/photos/m_extra.png', 0, ?)`)
      .run(NOW);
    raw
      .prepare(
        `INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'a1', 'manual', 'Manual', 'file:///x/gearos/documents/m_manual.pdf', ?)`
      )
      .run(NOW);
    raw
      .prepare(
        `INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d2', 'a1', 'warranty', 'Card', 'file:///x/gearos/documents/m_card.jpg', ?)`
      )
      .run(NOW);

    const snapshot = await readSnapshot(db, NOW);
    assert.equal(snapshot.format, 2);
    assert.equal(snapshot.tables.assets[0]?.photo_uri, 'media://photos/m_1.jpg');
    assert.equal(snapshot.tables.assets[1]?.photo_uri, 'https://example.com/fridge.jpg');
    assert.equal(snapshot.tables.asset_photos[0]?.uri, 'media://photos/m_extra.png');
    assert.deepEqual(snapshot.tables.documents.map((row) => row.kind).sort(), ['manual', 'warranty']);
    assert.deepEqual(portableMediaRefs(snapshot).sort(), [
      'media://documents/m_card.jpg',
      'media://documents/m_manual.pdf',
      'media://photos/m_1.jpg',
      'media://photos/m_extra.png',
    ]);
  });

  it('leaves sample items, and the records on them, out of a backup', async () => {
    const { db, raw } = await freshDb();
    insertAsset(raw, 'a1', 'Sofa', '', NOW);
    insertAsset(raw, 'seed-sample-tv', 'Sample TV', '', NOW);
    const maintenance = raw.prepare(
      `INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, 'Clean', '2027-01-01', ?)`
    );
    maintenance.run('m1', 'a1', NOW);
    maintenance.run('m2', 'seed-sample-tv', NOW);
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'seed-sample-tv', 'receipt', 'Receipt', 'file:///x/gearos/receipts/m_1.jpg', ?)`)
      .run(NOW);
    raw
      .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p1', 'seed-sample-tv', 'file:///x/gearos/photos/m_sample.jpg', 0, ?)`)
      .run(NOW);

    const snapshot = await readSnapshot(db, NOW);
    assert.deepEqual(snapshot.tables.assets.map((row) => row.id), ['a1']);
    assert.deepEqual(snapshot.tables.maintenance_records.map((row) => row.id), ['m1']);
    assert.deepEqual(snapshot.tables.documents, []);
    assert.deepEqual(snapshot.tables.asset_photos, []);
  });

  it('rejects files that are not backups', () => {
    assert.throws(() => parseSnapshot({ hello: 'world' }), SnapshotError);
    assert.throws(() => parseSnapshot(null), SnapshotError);
    assert.throws(
      () => parseSnapshot({ format: 2, tables: { assets: [], maintenance_records: [], documents: [] } }),
      SnapshotError
    );
  });

  it('still reads a backup made before extra photos were saved', () => {
    const snapshot = parseSnapshot({
      format: 1,
      schemaVersion: 20,
      createdAt: NOW,
      tables: { assets: [], maintenance_records: [], documents: [] },
    });
    assert.deepEqual(snapshot.tables.asset_photos, []);
  });

  it('restores an empty phone as real items, with the cover and the extra photos', async () => {
    const source = await freshDb();
    insertAsset(source.raw, 'a1', 'Sofa', 'file:///x/gearos/photos/m_1.jpg', NOW);
    source.raw
      .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p1', 'a1', 'file:///x/gearos/photos/m_extra.png', 0, ?)`)
      .run(NOW);
    source.raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'a1', 'Clean', '2027-01-01', ?)`)
      .run(NOW);
    source.raw
      .prepare(
        `INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'a1', 'manual', 'Manual', 'file:///x/gearos/documents/m_manual.pdf', ?)`
      )
      .run(NOW);
    const snapshot = parseSnapshot(JSON.parse(JSON.stringify(await readSnapshot(source.db, NOW))));

    const target = await freshDb();
    const summary = await applySnapshot(target.db, snapshot, (uri) => uri.replace('media://', 'file:///new/gearos/'));
    assert.deepEqual(summary, { added: 4, updated: 0, skipped: 0 });

    const asset = target.raw.prepare('SELECT name, photo_uri FROM assets WHERE id = ?').get('a1') as { name: string; photo_uri: string };
    assert.equal(asset.name, 'Sofa');
    assert.equal(asset.photo_uri, 'file:///new/gearos/photos/m_1.jpg');
    const extra = target.raw.prepare('SELECT uri FROM asset_photos WHERE id = ?').get('p1') as { uri: string };
    assert.equal(extra.uri, 'file:///new/gearos/photos/m_extra.png');
    const manual = target.raw.prepare('SELECT file_uri FROM documents WHERE id = ?').get('d1') as { file_uri: string };
    assert.equal(manual.file_uri, 'file:///new/gearos/documents/m_manual.pdf');
  });

  it('keeps a photo already on the phone when the backup was made before photos were saved', async () => {
    const source = await freshDb();
    insertAsset(source.raw, 'a1', 'Sofa (backup)', 'file:///x/gearos/photos/m_1.jpg', NOW + 5000);
    const snapshot = await readSnapshot(source.db, NOW);
    snapshot.format = 1;
    const asset = snapshot.tables.assets[0];
    if (asset) asset.photo_uri = '';

    const target = await freshDb();
    insertAsset(target.raw, 'a1', 'Sofa', 'file:///phone/gearos/photos/local.jpg', NOW);
    await applySnapshot(target.db, snapshot, identity);

    const restored = target.raw.prepare('SELECT name, photo_uri FROM assets WHERE id = ?').get('a1') as {
      name: string;
      photo_uri: string;
    };
    assert.equal(restored.name, 'Sofa (backup)');
    assert.equal(restored.photo_uri, 'file:///phone/gearos/photos/local.jpg');
  });

  it('does not bring back an extra photo deleted on this phone', async () => {
    const source = await freshDb();
    insertAsset(source.raw, 'a1', 'Sofa', '', NOW);
    source.raw
      .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p1', 'a1', 'file:///x/gearos/photos/m_extra.png', 0, ?)`)
      .run(NOW);
    const snapshot = await readSnapshot(source.db, NOW);

    const target = await freshDb();
    insertAsset(target.raw, 'a1', 'Sofa', '', NOW);
    target.raw
      .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p1', 'a1', 'file:///phone/gearos/photos/m_extra.png', 0, ?)`)
      .run(NOW);
    target.raw.prepare('DELETE FROM asset_photos WHERE id = ?').run('p1');

    const summary = await applySnapshot(target.db, snapshot, identity);
    assert.equal(summary.added, 0);
    assert.equal((target.raw.prepare('SELECT COUNT(*) AS n FROM asset_photos').get() as { n: number }).n, 0);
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
