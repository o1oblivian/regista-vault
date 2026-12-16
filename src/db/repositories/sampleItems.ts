import type { SQLiteDatabase } from 'expo-sqlite';

import { buildSampleItems, SAMPLE_ID_PREFIX } from '@/domain/assets/sampleItems';
import { todayIso } from '@/lib/dates';

import { assetVisible } from '../accountScope';
import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';
import { insertAssetRow } from './assetRow';
import { getSamplesDismissed, setSamplesDismissed } from './preferences';

/** Sample rows, including the older showcase (`seed-`) and developer demo (`demo-`) collections. */
const SAMPLE_ASSET = `(id LIKE 'seed-%' OR id LIKE 'demo-%')`;
const SAMPLE_CHILD = `(asset_id LIKE 'seed-%' OR asset_id LIKE 'demo-%')`;

/**
 * Puts the four sample items on this phone, dated from today and priced in `currency`. Samples loaded before (one
 * removed to the bin, say) are replaced, so loading twice never doubles them. Returns how many were added.
 * Their ids start `seed-`, which is what keeps them out of sync, the free allowance and every export. Their photos
 * are pictures that ship with the app, stored as short addresses (see `lib/samplePhotoUri`), so there is no file to
 * copy in or to clean up: replacing them is a row delete.
 */
export async function loadSampleItems(
  db: SQLiteDatabase,
  currency: string,
  today: string = todayIso(),
  options?: { userAsked?: boolean }
): Promise<number> {
  // Asking from the empty home screen is the only way back, and only while nothing of the owner's is saved.
  // Any other load stops once the samples have been sent away.
  if (options?.userAsked) {
    if (await hasRealItems(db)) return 0;
    await setSamplesDismissed(db, false);
  } else if (await getSamplesDismissed(db)) return 0;

  const items = buildSampleItems(today, currency);
  let inserted = false;
  await dbTransaction(db, async () => {
    // Remove samples can commit while this load is already queued. The flag wins.
    if (await getSamplesDismissed(db)) return;
    inserted = true;
    await dbRun(db, `DELETE FROM asset_photos WHERE ${SAMPLE_CHILD}`);
    await dbRun(db, `DELETE FROM maintenance_records WHERE ${SAMPLE_CHILD}`);
    await dbRun(db, `DELETE FROM documents WHERE ${SAMPLE_CHILD}`);
    await dbRun(db, `DELETE FROM assets WHERE ${SAMPLE_ASSET}`);
    const now = Date.now();
    for (const item of items) {
      await insertAssetRow(db, item.id, item.input, item.input.photoUrl, undefined);
      for (const [position, uri] of item.extraPhotos.entries()) {
        await dbRun(db, 'INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES (?, ?, ?, ?, ?)', [
          `${item.id}-photo-${position + 2}`,
          item.id,
          uri,
          position,
          now,
        ]);
      }
    }
  });
  return inserted ? items.length : 0;
}

/** Drops every sample row. The owner's own rows are not touched. Safe to call when there are none. */
export async function deleteAllSamples(db: SQLiteDatabase): Promise<void> {
  await dbTransaction(db, async () => {
    await dbRun(db, `DELETE FROM asset_photos WHERE ${SAMPLE_CHILD}`);
    await dbRun(db, `DELETE FROM maintenance_records WHERE ${SAMPLE_CHILD}`);
    await dbRun(db, `DELETE FROM documents WHERE ${SAMPLE_CHILD}`);
    await dbRun(db, `DELETE FROM assets WHERE ${SAMPLE_ASSET}`);
  });
}

/** Drops the loaded sample items. The owner's own rows are not touched. Safe to call when there are none. */
export async function clearLoadedSamples(db: SQLiteDatabase): Promise<void> {
  await deleteAllSamples(db);
}

/** A saved item of the owner's that this account can see right now. Samples and the bin do not count. */
export async function hasRealItems(db: SQLiteDatabase): Promise<boolean> {
  const row = await dbFirst<{ x: number }>(
    db,
    `SELECT 1 AS x FROM assets WHERE deleted_at IS NULL AND id NOT LIKE 'seed-%' AND id NOT LIKE 'demo-%' AND ${assetVisible()} LIMIT 1`
  );
  return row !== null;
}

/**
 * Removes every sample and records that choice in `app_meta`, so a reload, an account switch or a sync
 * cannot put the four sample items back.
 */
export async function dismissSamples(db: SQLiteDatabase): Promise<void> {
  await setSamplesDismissed(db, true);
  await deleteAllSamples(db);
}

/**
 * Startup, sign-in and sync. Samples stay gone once they were dismissed, and they also go as soon as a real
 * item is on the phone, even if an older build left the two mixed together.
 */
export async function enforceSampleDismissal(db: SQLiteDatabase): Promise<void> {
  const dismissed = await getSamplesDismissed(db);
  if (!dismissed && !(await hasRealItems(db))) return;
  if (!dismissed) await setSamplesDismissed(db, true);
  const leftover = await dbFirst<{ x: number }>(db, `SELECT 1 AS x FROM assets WHERE ${SAMPLE_ASSET} LIMIT 1`);
  if (leftover) await deleteAllSamples(db);
}

/**
 * Replaces sample rows left by an older build (plain names, no studio photo) with the current set.
 * Does nothing when no samples are loaded, so Remove samples stays removed. Does nothing when the rows
 * already match, so opening the app does not keep rewriting them.
 */
export async function upgradeSampleItems(db: SQLiteDatabase, today: string = todayIso()): Promise<void> {
  if ((await getSamplesDismissed(db)) || (await hasRealItems(db))) {
    await enforceSampleDismissal(db);
    return;
  }
  const rows = await dbAll<{ id: string; name: string; photo_uri: string | null; currency: string | null }>(
    db,
    `SELECT id, name, photo_uri, currency FROM assets WHERE deleted_at IS NULL AND id LIKE ?`,
    [`${SAMPLE_ID_PREFIX}%`],
  );
  if (rows.length === 0) return;

  const currency = rows.find((row) => row.currency)?.currency || 'AUD';
  const expected = buildSampleItems(today, currency);
  const photos = await dbAll<{ asset_id: string; uri: string }>(
    db,
    'SELECT asset_id, uri FROM asset_photos WHERE asset_id LIKE ? ORDER BY position',
    [`${SAMPLE_ID_PREFIX}%`],
  );
  const extras = new Map<string, string[]>();
  for (const photo of photos) {
    const list = extras.get(photo.asset_id) ?? [];
    list.push(photo.uri);
    extras.set(photo.asset_id, list);
  }

  const stale = rows.some((row) => {
    const item = expected.find((candidate) => candidate.id === row.id);
    if (!item) return true;
    const cover = row.photo_uri ?? '';
    const more = extras.get(row.id) ?? [];
    return row.name !== item.input.name || cover !== item.input.photoUrl || more.join('\n') !== item.extraPhotos.join('\n');
  });
  if (stale) await loadSampleItems(db, currency, today);
}
