import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { listAssetPhotos, makeCoverPhoto, removeCoverPhoto, shiftGalleryPhoto } from './assetPhotos';

const NOW = 1_800_000_000_000;

async function setup(cover: string) {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES ('a1', 'Lamp', 'Flos', 'IC', 'furniture', 10000, '2026-01-01', '2028-01-01', ?, 'Desk', ?, ?)`
    )
    .run(cover, NOW, NOW);
  raw
    .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p1', 'a1', 'https://example.com/plate.jpg', 0, 2)`)
    .run();
  raw
    .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p2', 'a1', 'https://example.com/mark.jpg', 1, 3)`)
    .run();
  return { db, raw };
}

describe('item photos', () => {
  it('moves the chosen photo to the cover and keeps the old cover in the gallery', async () => {
    const { db, raw } = await setup('https://example.com/cover.jpg');
    const cover = await makeCoverPhoto(db, 'a1', 'p2');
    assert.equal(cover, 'https://example.com/mark.jpg');
    const asset = raw.prepare('SELECT photo_uri AS uri, updated_at FROM assets WHERE id = ?').get('a1') as { uri: string; updated_at: number };
    assert.equal(asset.uri, 'https://example.com/mark.jpg');
    assert.notEqual(asset.updated_at, NOW);
    const photos = await listAssetPhotos(db, 'a1');
    assert.deepEqual(
      photos.map((photo) => photo.uri),
      ['https://example.com/plate.jpg', 'https://example.com/cover.jpg']
    );
  });

  it('does not keep an empty page when the first photo becomes the cover', async () => {
    const { db, raw } = await setup('');
    const cover = await makeCoverPhoto(db, 'a1', 'p1');
    assert.equal(cover, 'https://example.com/plate.jpg');
    const asset = raw.prepare('SELECT photo_uri AS uri FROM assets WHERE id = ?').get('a1') as { uri: string };
    assert.equal(asset.uri, 'https://example.com/plate.jpg');
    const photos = await listAssetPhotos(db, 'a1');
    assert.deepEqual(
      photos.map((photo) => photo.id),
      ['p2']
    );
  });

  it('promotes the next photo when the cover is removed', async () => {
    const { db, raw } = await setup('https://example.com/cover.jpg');
    const cover = await removeCoverPhoto(db, 'a1');
    assert.equal(cover, 'https://example.com/plate.jpg');
    const asset = raw.prepare('SELECT photo_uri AS uri FROM assets WHERE id = ?').get('a1') as { uri: string };
    assert.equal(asset.uri, 'https://example.com/plate.jpg');
    const photos = await listAssetPhotos(db, 'a1');
    assert.deepEqual(
      photos.map((photo) => photo.id),
      ['p2']
    );
  });

  it('moves an extra photo one place left and leaves the cover', async () => {
    const { db, raw } = await setup('https://example.com/cover.jpg');
    const cover = await shiftGalleryPhoto(db, 'a1', 2, -1);
    assert.equal(cover, null);
    const asset = raw.prepare('SELECT photo_uri AS uri FROM assets WHERE id = ?').get('a1') as { uri: string };
    assert.equal(asset.uri, 'https://example.com/cover.jpg');
    const photos = await listAssetPhotos(db, 'a1');
    assert.deepEqual(
      photos.map((photo) => photo.uri),
      ['https://example.com/mark.jpg', 'https://example.com/plate.jpg']
    );
  });

  it('makes the next photo the cover when the main photo moves right', async () => {
    const { db, raw } = await setup('https://example.com/cover.jpg');
    const cover = await shiftGalleryPhoto(db, 'a1', 0, 1);
    assert.equal(cover, 'https://example.com/plate.jpg');
    const asset = raw.prepare('SELECT photo_uri AS uri FROM assets WHERE id = ?').get('a1') as { uri: string };
    assert.equal(asset.uri, 'https://example.com/plate.jpg');
    const photos = await listAssetPhotos(db, 'a1');
    assert.deepEqual(
      photos.map((photo) => photo.uri),
      ['https://example.com/cover.jpg', 'https://example.com/mark.jpg']
    );
  });

  it('makes a photo the cover when it moves into the first place', async () => {
    const { db } = await setup('https://example.com/cover.jpg');
    const cover = await shiftGalleryPhoto(db, 'a1', 1, -1);
    assert.equal(cover, 'https://example.com/plate.jpg');
    const photos = await listAssetPhotos(db, 'a1');
    assert.deepEqual(
      photos.map((photo) => photo.uri),
      ['https://example.com/cover.jpg', 'https://example.com/mark.jpg']
    );
  });
});
