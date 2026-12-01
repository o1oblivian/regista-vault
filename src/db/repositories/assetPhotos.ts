import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from '@/lib/ids';
import { deleteMedia, persistMedia } from '@/lib/media-storage';

import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';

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
  const row = await dbFirst<PhotoRow>(db, 'SELECT id, asset_id, uri FROM asset_photos WHERE id = ?', [photoId]);
  if (!row) return;
  await dbRun(db, 'DELETE FROM asset_photos WHERE id = ?', [photoId]);
  deleteMedia(row.uri);
}

/** Makes an extra photo the cover; the old cover takes its place in the gallery. */
export async function makeCoverPhoto(db: SQLiteDatabase, assetId: string, photoId: string): Promise<void> {
  await dbTransaction(db, async () => {
    const extra = await dbFirst<PhotoRow>(db, 'SELECT id, asset_id, uri FROM asset_photos WHERE id = ? AND asset_id = ?', [photoId, assetId]);
    const asset = await dbFirst<{ photo_uri: string | null }>(db, 'SELECT photo_uri FROM assets WHERE id = ?', [assetId]);
    if (!extra || !asset) return;
    await dbRun(db, 'UPDATE asset_photos SET uri = ? WHERE id = ?', [asset.photo_uri ?? '', photoId]);
    await dbRun(db, 'UPDATE assets SET photo_uri = ? WHERE id = ?', [extra.uri, assetId]);
  });
}
