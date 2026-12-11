import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { DEMO_DOC_KINDS, DEMO_ITEMS, type DemoItem } from '@/data/demoCollection';
import { addMonthsIso, isoDateFromToday } from '@/lib/dates';
import { deleteMedia, persistMedia } from '@/lib/media-storage';
import { toCents } from '@/lib/money';
import { withTimeout } from '@/lib/with-timeout';

import { dbAll, dbRun, dbTransaction } from './query';
import { addSampleCollection, backfillSampleFiling } from './seed';
import { deleteAssetForever } from './repositories/assets';
import { syncNextServiceDate } from './repositories/maintenance';
import { refreshAssetStatus } from './repositories/proof';

/** The four sample document images, by document letter. They are plainly marked as samples. */
const DEMO_IMAGES: Record<string, number> = {
  r: require('../../assets/seed/demo-invoice.png'),
  w: require('../../assets/seed/demo-warranty.png'),
  m: require('../../assets/seed/demo-manual.png'),
  i: require('../../assets/seed/demo-insurance.png'),
};

interface StoredDemoDoc {
  id: string;
  assetId: string;
  letter: string;
  title: string;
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

async function storeDemoDoc(item: DemoItem, letter: string, localUri: string): Promise<StoredDemoDoc> {
  const fileUri = await persistMedia(localUri, 'documents', 'image/png');
  const meta = DEMO_DOC_KINDS[letter];
  return {
    id: `${item.id}-doc-${letter}`,
    assetId: item.id,
    letter,
    title: `${item.name}: ${meta?.label ?? 'document'}`,
    fileUri,
    sizeBytes: readSize(fileUri),
  };
}

async function insertDemoAsset(db: SQLiteDatabase, item: DemoItem, receiptUri: string | undefined): Promise<void> {
  const now = Date.now();
  await dbRun(
    db,
    `INSERT OR IGNORE INTO assets (
       id, name, brand, model_number, category, serial_number, purchase_price_cents, currency,
       purchase_date, warranty_end_date, warranty_provider, photo_uri, receipt_uri, location,
       status, specs_json, maintenance_interval_days, next_service_date, service_notes,
       created_at, updated_at, store, item_type, filed_as, work_use_pct, gst_cents, price_tax, tax_claimable
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.id,
      item.name,
      item.brand,
      item.model,
      item.category,
      item.serial ?? `DEMO-${item.id.slice(5, 9).toUpperCase()}-${Math.abs(hash(item.id)) % 1_000_000}`,
      toCents(item.price),
      'AUD',
      item.bought,
      addMonthsIso(item.bought, item.warrantyMonths),
      `${item.brand} warranty (${item.warrantyMonths} months)`,
      '',
      receiptUri ?? null,
      item.location,
      'unverified',
      JSON.stringify({ ...item.specs, Source: 'Demo data' }),
      item.service?.every ?? null,
      null,
      'Demo item. Not a real record.',
      now,
      now,
      item.store,
      null,
      item.recordClass ?? null,
      item.workUse ?? 100,
      item.gst ? toCents(item.price / 11) : null,
      item.gst ? 'included' : null,
      // The demo marks the work items that carry GST as claimable, so the tax summary has something to show.
      item.recordClass === 'work' && item.gst ? 1 : 0,
    ]
  );
}

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) | 0;
  return value;
}

async function insertDemoServices(db: SQLiteDatabase, item: DemoItem): Promise<void> {
  const service = item.service;
  if (!service) return;
  const now = Date.now();
  await dbRun(
    db,
    `INSERT OR IGNORE INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, ?, ?, ?)`,
    [`${item.id}-pending`, item.id, service.title, isoDateFromToday(service.dueIn), now]
  );
  const done = isoDateFromToday(-service.lastAgo);
  await dbRun(
    db,
    `INSERT OR IGNORE INTO maintenance_records
       (id, asset_id, title, due_date, completed_date, cost_cents, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `${item.id}-done`,
      item.id,
      service.title,
      done,
      done,
      service.cost > 0 ? toCents(service.cost) : null,
      'Completed. Demo record.',
      now,
    ]
  );
}

/**
 * Adds every demo item that is not already present, with its documents and service history, in one
 * transaction. Returns how many items were added and how many documents.
 */
export async function addDemoCollection(db: SQLiteDatabase): Promise<{ items: number; documents: number }> {
  // The showcase pieces (Rolex, Birkin, Leica, LG, Breville, Honda) come from the sample collection, filed and priced.
  const sampleItems = await addSampleCollection(db);
  await backfillSampleFiling(db);
  const existing = await dbAll<{ id: string }>(db, "SELECT id FROM assets WHERE id LIKE 'demo-%'");
  const present = new Set(existing.map((row) => row.id));
  const items = DEMO_ITEMS.filter((item) => !present.has(item.id));
  if (items.length === 0) return { items: sampleItems, documents: 0 };

  const localUris: Record<string, string> = {};
  const stored: StoredDemoDoc[] = [];
  try {
    for (const [letter, source] of Object.entries(DEMO_IMAGES)) {
      const [asset] = await withTimeout(() => Asset.loadAsync(source), `demo.asset:${letter}`);
      if (!asset?.localUri) throw new Error('A demo document image could not be loaded.');
      localUris[letter] = asset.localUri;
    }
    for (const item of items) {
      for (const letter of item.docs) {
        const localUri = localUris[letter];
        if (localUri) stored.push(await storeDemoDoc(item, letter, localUri));
      }
    }

    await dbTransaction(db, async () => {
      for (const item of items) {
        const receipt = stored.find((doc) => doc.assetId === item.id && doc.letter === 'r');
        await insertDemoAsset(db, item, receipt?.fileUri);
        await insertDemoServices(db, item);
        await syncNextServiceDate(db, item.id);
      }
      const newest = Date.now();
      for (const [index, doc] of stored.entries()) {
        const kind = DEMO_DOC_KINDS[doc.letter]?.kind ?? 'other';
        await dbRun(
          db,
          `INSERT OR IGNORE INTO documents (id, asset_id, kind, title, file_uri, mime_type, size_bytes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [doc.id, doc.assetId, kind, doc.title, doc.fileUri, 'image/png', doc.sizeBytes, newest - index * 30_000]
        );
      }
      for (const item of items) await refreshAssetStatus(db, item.id);
    });
  } catch (error) {
    stored.forEach((doc) => deleteMedia(doc.fileUri));
    throw error;
  }
  return { items: items.length + sampleItems, documents: stored.length };
}

/** Removes every demo item with its documents and service history. Items you added yourself are never touched. */
export async function removeDemoCollection(db: SQLiteDatabase): Promise<number> {
  const rows = await dbAll<{ id: string }>(db, "SELECT id FROM assets WHERE id LIKE 'demo-%'");
  for (const row of rows) await deleteAssetForever(db, row.id);
  return rows.length;
}
