import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { SEED_ASSETS, type SeedAsset } from '@/data/seedData';
import { SEED_DOCUMENTS, type SeedDocument } from '@/data/seedDocuments';
import { isoDateFromToday } from '@/lib/dates';
import { deleteMedia, persistMedia } from '@/lib/media-storage';
import { toCents } from '@/lib/money';
import { withTimeout } from '@/lib/with-timeout';

import { dbAll, dbFirst, dbRun, dbTransaction } from './query';
import { refreshAssetStatus } from './repositories/proof';
import { syncNextServiceDate } from './repositories/maintenance';

const SEED_FLAG = 'sample_collection_v1';

interface StoredDocument {
  seed: SeedDocument;
  fileUri: string;
  sizeBytes: number | null;
}

function readSize(uri: string): number | null {
  try {
    const size = new File(uri).size;
    return typeof size === 'number' ? size : null;
  } catch {
    return null;
  }
}

/** Copies a bundled sample document into permanent storage, like a document the user added. */
async function storeDocument(seed: SeedDocument): Promise<StoredDocument> {
  const [asset] = await withTimeout(() => Asset.loadAsync(seed.source), `seed.asset:${seed.id}`);
  if (!asset?.localUri) throw new Error(`Sample document "${seed.title}" could not be loaded.`);
  const fileUri = await persistMedia(asset.localUri, 'documents', 'image/png');
  return { seed, fileUri, sizeBytes: readSize(fileUri) };
}

async function insertAsset(db: SQLiteDatabase, seed: SeedAsset, receiptUri: string | undefined): Promise<void> {
  const now = Date.now();
  await dbRun(
    db,
    `INSERT OR IGNORE INTO assets (
       id, name, brand, model_number, category, serial_number, purchase_price_cents, currency,
       purchase_date, warranty_end_date, warranty_provider, photo_uri, receipt_uri, location,
       status, specs_json, maintenance_interval_days, next_service_date, service_notes,
       created_at, updated_at, store, filed_as, work_use_pct, gst_cents
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      seed.id,
      seed.name,
      seed.brand,
      seed.modelNumber,
      seed.category,
      seed.serialNumber ?? null,
      toCents(seed.purchasePrice),
      seed.currency,
      seed.purchaseDate,
      seed.warrantyEndDate,
      seed.warrantyProvider ?? null,
      seed.photoUrl,
      receiptUri ?? null,
      seed.location,
      'unverified',
      JSON.stringify(seed.specs),
      seed.maintenanceIntervalDays ?? null,
      seed.nextService ? isoDateFromToday(seed.nextService.dueInDays) : null,
      seed.serviceNotes ?? null,
      now,
      now,
      seed.store ?? null,
      seed.recordClass ?? null,
      seed.workUsePct ?? 100,
      seed.gstPaid === undefined ? null : toCents(seed.gstPaid),
    ]
  );
}

async function insertServices(db: SQLiteDatabase, seed: SeedAsset): Promise<void> {
  const now = Date.now();
  if (seed.nextService) {
    await dbRun(
      db,
      `INSERT OR IGNORE INTO maintenance_records (id, asset_id, title, due_date, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [`${seed.id}-pending`, seed.id, seed.nextService.title, isoDateFromToday(seed.nextService.dueInDays), now]
    );
  }
  for (const [index, service] of seed.history.entries()) {
    const completedDate = isoDateFromToday(-service.daysAgo);
    await dbRun(
      db,
      `INSERT OR IGNORE INTO maintenance_records
         (id, asset_id, title, due_date, completed_date, cost_cents, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `${seed.id}-done-${index}`,
        seed.id,
        service.title,
        completedDate,
        completedDate,
        service.cost === undefined ? null : toCents(service.cost),
        service.notes ?? null,
        now,
      ]
    );
  }
}

async function insertDocument(db: SQLiteDatabase, stored: StoredDocument, createdAt: number): Promise<void> {
  const { seed, fileUri, sizeBytes } = stored;
  await dbRun(
    db,
    `INSERT OR IGNORE INTO documents (id, asset_id, kind, title, file_uri, mime_type, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [seed.id, seed.assetId, seed.kind, seed.title, fileUri, 'image/png', sizeBytes, createdAt]
  );
}

/**
 * Adds every sample item that is not already present, with its service history and vault
 * documents, in one transaction. Returns how many items were added.
 */
export async function addSampleCollection(db: SQLiteDatabase): Promise<number> {
  const existing = await dbAll<{ id: string }>(db, 'SELECT id FROM assets');
  const present = new Set(existing.map((row) => row.id));
  const assets = SEED_ASSETS.filter((asset) => !present.has(asset.id));
  if (assets.length === 0) return 0;

  const wanted = new Set(assets.map((asset) => asset.id));
  const stored: StoredDocument[] = [];

  try {
    for (const document of SEED_DOCUMENTS.filter((item) => wanted.has(item.assetId))) {
      stored.push(await storeDocument(document));
    }

    await dbTransaction(db, async () => {
      for (const asset of assets) {
        const receipt = stored.find((item) => item.seed.assetId === asset.id && item.seed.kind === 'receipt');
        await insertAsset(db, asset, receipt?.fileUri);
        await insertServices(db, asset);
        await syncNextServiceDate(db, asset.id);
      }
      const newest = Date.now();
      for (const [index, document] of stored.entries()) {
        await insertDocument(db, document, newest - index * 60_000);
      }
      for (const asset of assets) await refreshAssetStatus(db, asset.id);
    });
  } catch (error) {
    stored.forEach((item) => deleteMedia(item.fileUri));
    throw error;
  }
  return assets.length;
}

/** Libraries seeded before a sample photo existed keep a blank photo; fill only those, never a photo the user set. */
async function fillMissingSeedPhotos(db: SQLiteDatabase): Promise<void> {
  for (const asset of SEED_ASSETS) {
    if (asset.photoUrl === '') continue;
    await dbRun(db, "UPDATE assets SET photo_uri = ? WHERE id = ? AND photo_uri = ''", [asset.photoUrl, asset.id]);
  }
}

/**
 * Gives sample items that were loaded before they carried filing details their record class, work-use share,
 * store and GST, and turns the old LG G3 sample into the C3. Only fills what is still blank, so anything the
 * owner has set is never overwritten.
 */
export async function backfillSampleFiling(db: SQLiteDatabase): Promise<void> {
  await dbRun(
    db,
    `UPDATE assets SET name = ?, model_number = ?, serial_number = ?, purchase_price_cents = ?
     WHERE id = 'seed-lg-g3-oled' AND model_number = 'OLED65G3PUA'`,
    ['LG C3 65" OLED evo 4K', 'OLED65C3PSA', '308KCDM3B642', toCents(3299)]
  );
  await dbRun(db, "UPDATE documents SET title = 'LG C3 OLED: tax invoice' WHERE id = 'seed-doc-lg-invoice' AND title LIKE 'LG G3%'");
  for (const seed of SEED_ASSETS) {
    if (!seed.recordClass) continue;
    await dbRun(
      db,
      `UPDATE assets SET filed_as = ?, work_use_pct = ?, store = COALESCE(store, ?), gst_cents = COALESCE(gst_cents, ?)
       WHERE id = ? AND filed_as IS NULL`,
      [
        seed.recordClass,
        seed.workUsePct ?? 100,
        seed.store ?? null,
        seed.gstPaid === undefined ? null : toCents(seed.gstPaid),
        seed.id,
      ]
    );
  }
}

/** First launch only: load the sample collection into an empty library, then never offer it again. */
export async function seedIfNeeded(db: SQLiteDatabase): Promise<void> {
  await fillMissingSeedPhotos(db);
  await backfillSampleFiling(db);

  const flag = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [SEED_FLAG]);
  if (flag) return;

  const counts = await dbFirst<{ total: number }>(db, 'SELECT COUNT(*) AS total FROM assets');
  if ((counts?.total ?? 0) === 0) await addSampleCollection(db);

  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [SEED_FLAG, '1']);
}
