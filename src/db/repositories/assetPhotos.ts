import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from '@/lib/ids';

import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';
import { assertVaultEditable } from './vaultAccess';

/** Loaded only when a photo file is copied or deleted, so SQL tests do not pull in React Native. */
async function mediaStorage() {
  return import('@/lib/mediaStorage');
}

/** An extra photo of an item. The cover is the asset's own `photoUrl`. */
export interface AssetPhotoEntry {
  id: string;
  assetId: string;
  uri: string;
}

interface PhotoRow {
  id: string;
  asset_id: string;
  uri: string;
}

/** The extra photos of an item in the order they were added. */
export async function listAssetPhotos(db: SQLiteDatabase, assetId: string): Promise<AssetPhotoEntry[]> {
  const rows = await dbAll<PhotoRow>(
    db,
    'SELECT id, asset_id, uri FROM asset_photos WHERE asset_id = ? ORDER BY position, created_at',
    [assetId]
  );
  return rows.map((row) => ({ id: row.id, assetId: row.asset_id, uri: row.uri }));
}

/** Copies a captured or picked image into permanent storage and adds it to the item. */
export async function addAssetPhoto(db: SQLiteDatabase, assetId: string, sourceUri: string, mimeType?: string): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  const { persistMedia, deleteMedia } = await mediaStorage();
  const stored = await persistMedia(sourceUri, 'photos', mimeType);
  try {
    const last = await dbFirst<{ position: number | null }>(
      db,
      'SELECT MAX(position) AS position FROM asset_photos WHERE asset_id = ?',
      [assetId]
    );
    await dbRun(db, 'INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES (?, ?, ?, ?, ?)', [
      createId('photo'),
      assetId,
      stored,
      (last?.position ?? -1) + 1,
      Date.now(),
    ]);
  } catch (error) {
    deleteMedia(stored);
    throw error;
  }
}

/** Removes an extra photo and its file. */
export async function removeAssetPhoto(db: SQLiteDatabase, photoId: string): Promise<void> {
  await assertVaultEditable(db, 'photo', photoId);
  const row = await dbFirst<PhotoRow>(db, 'SELECT id, asset_id, uri FROM asset_photos WHERE id = ?', [photoId]);
  if (!row) return;
  await dbRun(db, 'DELETE FROM asset_photos WHERE id = ?', [photoId]);
  if (row.uri.startsWith('file://')) {
    const { deleteMedia } = await mediaStorage();
    deleteMedia(row.uri);
  }
}

/**
 * Makes an extra photo the cover and returns the uri now stored on the item.
 * A blank cover is removed instead of being kept as an empty gallery page.
 * The old cover takes that photo's place when it was a real image.
 */
export async function makeCoverPhoto(db: SQLiteDatabase, assetId: string, photoId: string): Promise<string | null> {
  await assertVaultEditable(db, 'asset', assetId);
  let cover: string | null = null;
  await dbTransaction(db, async () => {
    const extra = await dbFirst<PhotoRow>(db, 'SELECT id, asset_id, uri FROM asset_photos WHERE id = ? AND asset_id = ?', [photoId, assetId]);
    const asset = await dbFirst<{ photo_uri: string | null }>(db, 'SELECT photo_uri FROM assets WHERE id = ?', [assetId]);
    if (!extra || !asset) return;
    const previous = asset.photo_uri ?? '';
    if (previous.trim() === '') {
      await dbRun(db, 'DELETE FROM asset_photos WHERE id = ?', [photoId]);
    } else {
      await dbRun(db, 'UPDATE asset_photos SET uri = ? WHERE id = ?', [previous, photoId]);
    }
    await dbRun(db, 'UPDATE assets SET photo_uri = ?, updated_at = ? WHERE id = ?', [extra.uri, Date.now(), assetId]);
    cover = extra.uri;
  });
  return cover;
}

/**
 * Deletes the cover. The first extra photo becomes the cover when there is one.
 * Returns the uri now stored on the item, or an empty string when none remains.
 */
export async function removeCoverPhoto(db: SQLiteDatabase, assetId: string): Promise<string> {
  await assertVaultEditable(db, 'asset', assetId);
  let nextUri = '';
  let oldUri = '';
  await dbTransaction(db, async () => {
    const asset = await dbFirst<{ photo_uri: string | null }>(db, 'SELECT photo_uri FROM assets WHERE id = ?', [assetId]);
    if (!asset) return;
    oldUri = asset.photo_uri ?? '';
    const next = await dbFirst<PhotoRow>(
      db,
      'SELECT id, asset_id, uri FROM asset_photos WHERE asset_id = ? ORDER BY position, created_at LIMIT 1',
      [assetId]
    );
    if (next) {
      await dbRun(db, 'DELETE FROM asset_photos WHERE id = ?', [next.id]);
      nextUri = next.uri;
    }
    await dbRun(db, 'UPDATE assets SET photo_uri = ?, updated_at = ? WHERE id = ?', [nextUri, Date.now(), assetId]);
  });
  if (oldUri !== nextUri && oldUri.startsWith('file://')) {
    const { deleteMedia } = await mediaStorage();
    deleteMedia(oldUri);
  }
  return nextUri;
}

type GallerySlot = { kind: 'cover' } | { kind: 'extra'; id: string };

/**
 * Moves one gallery photo a single step. The first photo is the cover (`photo_uri`).
 * Moving into or out of the first place swaps that photo with the cover.
 * Moving two extra photos only rewrites their order.
 * Returns the new cover uri when the cover changed, otherwise null.
 */
export async function shiftGalleryPhoto(
  db: SQLiteDatabase,
  assetId: string,
  index: number,
  delta: -1 | 1
): Promise<string | null> {
  await assertVaultEditable(db, 'asset', assetId);
  const asset = await dbFirst<{ photo_uri: string | null }>(db, 'SELECT photo_uri FROM assets WHERE id = ?', [assetId]);
  if (!asset) return null;
  const extras = await dbAll<{ id: string }>(
    db,
    'SELECT id FROM asset_photos WHERE asset_id = ? ORDER BY position, created_at',
    [assetId]
  );
  const cover = (asset.photo_uri ?? '').trim();
  const slots: GallerySlot[] = [...(cover ? [{ kind: 'cover' as const }] : []), ...extras.map((row) => ({ kind: 'extra' as const, id: row.id }))];
  const target = index + delta;
  if (index < 0 || target < 0 || index >= slots.length || target >= slots.length) return null;

  const next = slots.slice();
  const moved = next[index];
  if (!moved) return null;
  next.splice(index, 1);
  next.splice(target, 0, moved);

  const first = next[0];
  if (slots[0]?.kind === 'cover' && first?.kind === 'extra') return makeCoverPhoto(db, assetId, first.id);

  const order = next.flatMap((slot) => (slot.kind === 'extra' ? [slot.id] : []));
  await dbTransaction(db, async () => {
    for (let position = 0; position < order.length; position += 1) {
      await dbRun(db, 'UPDATE asset_photos SET position = ? WHERE id = ?', [position, order[position]]);
    }
  });
  return null;
}
