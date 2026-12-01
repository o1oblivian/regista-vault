import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { deleteDocument, listBinnedDocumentIds, listBinnedDocuments, restoreDocument } from './documentBin';

const NOW = 1_800_000_000_000;

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, serial_number, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, receipt_uri, location, status, created_at, updated_at)
       VALUES ('a1', 'Sofa', 'Brand', 'M1', 'furniture', 'SN1', 120000, '2026-01-01', '2028-01-01', '', 'file://receipt', 'Lounge', 'verified', ?, ?)`
    )
    .run(NOW, NOW);
  const insert = raw.prepare(
    `INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES (?, 'a1', ?, ?, ?, ?)`
  );
  insert.run('d-receipt', 'receipt', 'Sofa receipt', 'file://receipt', NOW);
  insert.run('d-manual', 'manual', 'Sofa manual', 'file://manual', NOW);
  return { db, raw };
}

const asset = (raw: ReturnType<typeof createTestDb>['raw']) =>
  raw.prepare('SELECT receipt_uri, status FROM assets WHERE id = ?').get('a1') as {
    receipt_uri: string | null;
    status: string;
  };

describe('document bin', () => {
  it('moves a document to the bin without touching its row, and lists it there', async () => {
    const { db, raw } = await setup();

    await deleteDocument(db, 'd-manual', NOW + 1000);

    const binned = await listBinnedDocuments(db);
    assert.deepEqual(
      binned.map((document) => [document.id, document.deletedAt, document.assetName]),
      [['d-manual', NOW + 1000, 'Sofa']]
    );
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n, 2, 'row is kept');
  });

  it('keeps the first delete time when a document is binned twice', async () => {
    const { db } = await setup();
    await deleteDocument(db, 'd-manual', NOW + 1000);
    await deleteDocument(db, 'd-manual', NOW + 9000);
    assert.equal((await listBinnedDocuments(db))[0]?.deletedAt, NOW + 1000);
  });

  it('brings a document back on restore', async () => {
    const { db } = await setup();
    await deleteDocument(db, 'd-manual');
    await restoreDocument(db, 'd-manual');
    assert.equal((await listBinnedDocuments(db)).length, 0);
  });

  it('removes proof while a primary receipt is binned, and returns it on restore', async () => {
    const { db, raw } = await setup();
    assert.equal(asset(raw).receipt_uri, 'file://receipt');

    await deleteDocument(db, 'd-receipt');
    assert.equal(asset(raw).receipt_uri, null);
    assert.equal(asset(raw).status, 'partial', 'a serial alone is only partial proof');

    await restoreDocument(db, 'd-receipt');
    assert.equal(asset(raw).receipt_uri, 'file://receipt');
    assert.equal(asset(raw).status, 'verified');
  });

  it('lists only documents deleted before a cutoff', async () => {
    const { db } = await setup();
    await deleteDocument(db, 'd-manual', NOW);
    await deleteDocument(db, 'd-receipt', NOW + 5000);

    assert.deepEqual((await listBinnedDocumentIds(db)).sort(), ['d-manual', 'd-receipt']);
    assert.deepEqual(await listBinnedDocumentIds(db, NOW + 1000), ['d-manual']);
  });
});
