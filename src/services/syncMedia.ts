import { File, UploadType } from 'expo-file-system';
import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll, dbFirst, dbRun } from '@/db/query';
import { isFileOnDevice, mediaFile } from '@/lib/media-storage';
import { getSupabase } from '@/services/supabase/client';

import type { SyncChanges } from './syncChanges';
import {
  fileNameOf,
  folderOf,
  localColumn,
  planDownloads,
  planUploads,
  stampUploads,
  type RemoteFile,
  type SharedField,
  type SharedTable,
  type SharedUpload,
} from './syncMediaPlan';

/** Household and fleet files. Members of the workspace can read and write it. See migration 0003. */
const BUCKET = 'vault-documents';
const BATCH = 3;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

function contentTypeOf(path: string): string {
  return CONTENT_TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

interface LocalRef {
  table: SharedTable;
  id: string;
  field: SharedField;
  localUri: string;
}

async function rowsById<T>(db: SQLiteDatabase, table: SharedTable, columns: string, ids: readonly string[]): Promise<T[]> {
  const rows: T[] = [];
  for (let start = 0; start < ids.length; start += 80) {
    const slice = ids.slice(start, start + 80);
    const found = await dbAll<T>(
      db,
      `SELECT ${columns} FROM ${table} WHERE id IN (${slice.map(() => '?').join(', ')})`,
      [...slice]
    );
    rows.push(...found);
  }
  return rows;
}

/** The files behind the rows about to be pushed, read from this phone. */
async function localFiles(db: SQLiteDatabase, changes: SyncChanges): Promise<LocalRef[]> {
  const refs: LocalRef[] = [];
  const assetIds = [...changes.assets.created, ...changes.assets.updated].map((row) => String(row.id));
  const assets = await rowsById<{ id: string; photo_uri: string | null; receipt_uri: string | null }>(
    db,
    'assets',
    'id, photo_uri, receipt_uri',
    assetIds
  );
  for (const asset of assets) {
    if (asset.photo_uri) refs.push({ table: 'assets', id: asset.id, field: 'photo', localUri: asset.photo_uri });
    if (asset.receipt_uri) refs.push({ table: 'assets', id: asset.id, field: 'receipt', localUri: asset.receipt_uri });
  }
  const documentIds = [...changes.documents.created, ...changes.documents.updated].map((row) => String(row.id));
  const documents = await rowsById<{ id: string; file_uri: string | null }>(db, 'documents', 'id, file_uri', documentIds);
  for (const document of documents) {
    if (document.file_uri) refs.push({ table: 'documents', id: document.id, field: 'file', localUri: document.file_uri });
  }
  return refs;
}

async function putFile(localUri: string, storagePath: string): Promise<void> {
  const client = getSupabase();
  if (!client) throw new Error('Sync is not switched on in this build.');
  const bucket = client.storage.from(BUCKET);
  const local = new File(localUri);
  const contentType = contentTypeOf(storagePath);
  if (Platform.OS === 'web') {
    const { error } = await bucket.upload(storagePath, new Blob([await local.arrayBuffer()], { type: contentType }), {
      contentType,
      upsert: true,
    });
    if (error) throw error;
    return;
  }
  const { data, error } = await bucket.createSignedUploadUrl(storagePath, { upsert: true });
  if (error || !data) throw error ?? new Error('Could not start the file upload.');
  const result = await local.upload(data.signedUrl, {
    httpMethod: 'PUT',
    uploadType: UploadType.BINARY_CONTENT,
    mimeType: contentType,
    // A binary upload ignores mimeType and sends no type. Storage then rejects the file as
    // application/octet-stream, so the type has to travel in the header.
    headers: { 'Content-Type': contentType, 'x-upsert': 'true' },
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(result.body.trim().slice(0, 180) || `Upload failed (${result.status}).`);
  }
}

/**
 * Uploads the files for the outgoing rows into the household folder and names them on those rows.
 * A file that is missing or will not upload is left off the row; the records still sync.
 */
export async function shareOutgoingFiles(db: SQLiteDatabase, workspaceId: string, changes: SyncChanges): Promise<SyncChanges> {
  if (!getSupabase()) return changes;
  const planned = planUploads(workspaceId, await localFiles(db, changes));
  const uploaded: SharedUpload[] = [];
  for (let start = 0; start < planned.length; start += BATCH) {
    const batch = planned.slice(start, start + BATCH);
    await Promise.all(
      batch.map(async (file) => {
        if (!isFileOnDevice(file.localUri)) return;
        try {
          await putFile(file.localUri, file.storagePath);
          uploaded.push(file);
        } catch (error) {
          console.warn('Could not share a file with the household', file.storagePath, error);
        }
      })
    );
  }
  return stampUploads(changes, uploaded);
}

/**
 * Points a row at a file now on this phone. `updated_at` moves by one millisecond so the touch trigger, which
 * fires only when `updated_at` is left unchanged, does not stamp "now" and send the row straight back.
 */
async function remember(db: SQLiteDatabase, file: RemoteFile, uri: string): Promise<void> {
  const column = localColumn(file.field);
  const current = await dbFirst<{ uri: string | null }>(db, `SELECT ${column} AS uri FROM ${file.table} WHERE id = ?`, [file.id]);
  if (!current || isFileOnDevice(current.uri ?? undefined)) return;
  await dbRun(db, `UPDATE ${file.table} SET ${column} = ?, updated_at = updated_at + 1 WHERE id = ?`, [uri, file.id]);
}

/** Fetches shared files this phone does not already have, and points the records at the local copies. */
export async function downloadSharedFiles(db: SQLiteDatabase, changes: SyncChanges): Promise<number> {
  const client = getSupabase();
  if (!client) return 0;
  const wanted = planDownloads(changes);
  let saved = 0;
  const bucket = client.storage.from(BUCKET);
  for (let start = 0; start < wanted.length; start += BATCH) {
    const batch = wanted.slice(start, start + BATCH);
    await Promise.all(
      batch.map(async (file) => {
        const folder = folderOf(file.storagePath);
        if (!folder) return;
        try {
          const destination = mediaFile(folder, fileNameOf(file.storagePath));
          if (!destination.exists) {
            const signed = await bucket.createSignedUrl(file.storagePath, 600);
            if (signed.error || !signed.data) throw signed.error ?? new Error('Could not start the file download.');
            await File.downloadFileAsync(signed.data.signedUrl, destination);
          }
          await remember(db, file, destination.uri);
          saved += 1;
        } catch (error) {
          console.warn('Could not fetch a shared file', file.storagePath, error);
        }
      })
    );
  }
  return saved;
}
