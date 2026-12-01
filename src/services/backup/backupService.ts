import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { mediaFile, type MediaFolder } from '@/lib/media-storage';
import { getSupabase } from '@/services/supabase/client';

import {
  SnapshotError,
  applySnapshot,
  parsePortableUri,
  parseSnapshot,
  portableMediaRefs,
  readSnapshot,
  type RestoreSummary,
} from './snapshot';

/** The private Storage bucket from `supabase/migrations`. Each person can only reach their own folder. */
const BUCKET = 'gearos-backups';
const SIGN_BATCH = 50;
const SIGNED_URL_SECONDS = 600;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export interface BackupInfo {
  /** Epoch milliseconds of the last backup, or null when there is none. */
  lastBackupAt: number | null;
}

export interface BackupResult {
  items: number;
  filesUploaded: number;
  filesFailed: number;
}

export interface RestoreResult extends RestoreSummary {
  filesFailed: number;
}

function storage() {
  const supabase = getSupabase();
  if (!supabase) throw new SnapshotError('Backup is not switched on in this build.');
  return supabase.storage.from(BUCKET);
}

function snapshotPath(userId: string): string {
  return `${userId}/snapshot.json`;
}

function mediaPath(userId: string, folder: string, file: string): string {
  return `${userId}/media/${folder}/${file}`;
}

function contentTypeOf(file: string): string {
  return CONTENT_TYPES[file.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

/** Names already uploaded for one media folder. Files are never edited once saved, so a name means "done". */
async function listUploaded(userId: string, folder: MediaFolder): Promise<Set<string>> {
  const names = new Set<string>();
  const bucket = storage();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket.list(`${userId}/media/${folder}`, { limit: 1000, offset });
    if (error) throw error;
    for (const entry of data ?? []) names.add(entry.name);
    if (!data || data.length < 1000) return names;
  }
}

export async function getBackupInfo(userId: string): Promise<BackupInfo> {
  const { data, error } = await storage().list(userId, { search: 'snapshot.json', limit: 1 });
  if (error) throw error;
  const entry = data?.find((item) => item.name === 'snapshot.json');
  const stamp = entry?.updated_at ?? entry?.created_at;
  return { lastBackupAt: stamp ? new Date(stamp).getTime() : null };
}

/** Saves every item, record and document row, and uploads any photo or file the cloud does not have yet. */
export async function backupNow(db: SQLiteDatabase, userId: string): Promise<BackupResult> {
  const snapshot = await readSnapshot(db);
  const bucket = storage();

  const refs = portableMediaRefs(snapshot).flatMap((ref) => {
    const parsed = parsePortableUri(ref);
    return parsed ? [{ folder: parsed.folder as MediaFolder, file: parsed.file }] : [];
  });

  const uploaded = new Map<MediaFolder, Set<string>>();
  let filesUploaded = 0;
  let filesFailed = 0;

  for (const { folder, file } of refs) {
    if (!uploaded.has(folder)) uploaded.set(folder, await listUploaded(userId, folder));
    if (uploaded.get(folder)?.has(file)) continue;

    try {
      const local = mediaFile(folder, file);
      if (!local.exists) {
        filesFailed += 1;
        continue;
      }
      const { error } = await bucket.upload(mediaPath(userId, folder, file), await local.bytes(), {
        contentType: contentTypeOf(file),
        upsert: true,
      });
      if (error) throw error;
      filesUploaded += 1;
    } catch (error) {
      console.warn('Could not upload backup file', file, error);
      filesFailed += 1;
    }
  }

  const { error } = await bucket.upload(snapshotPath(userId), JSON.stringify(snapshot), {
    contentType: 'application/json',
    upsert: true,
  });
  if (error) throw error;

  return { items: snapshot.tables.assets.length, filesUploaded, filesFailed };
}

/** Brings the backup back, merging it with what is on this phone (see `applySnapshot` for the rules). */
export async function restoreBackup(db: SQLiteDatabase, userId: string): Promise<RestoreResult> {
  const bucket = storage();

  const { data: signed, error: signError } = await bucket.createSignedUrl(snapshotPath(userId), SIGNED_URL_SECONDS);
  if (signError || !signed) throw new SnapshotError('There is no backup for this account yet.');
  const response = await fetch(signed.signedUrl);
  if (!response.ok) throw new SnapshotError('Could not download the backup. Try again.');
  const snapshot = parseSnapshot(await response.json());

  // Download the files this phone does not already have, a batch at a time.
  const missing = portableMediaRefs(snapshot).flatMap((ref) => {
    const parsed = parsePortableUri(ref);
    if (!parsed) return [];
    const folder = parsed.folder as MediaFolder;
    return mediaFile(folder, parsed.file).exists ? [] : [{ folder, file: parsed.file }];
  });

  let filesFailed = 0;
  for (let start = 0; start < missing.length; start += SIGN_BATCH) {
    const batch = missing.slice(start, start + SIGN_BATCH);
    const { data, error } = await bucket.createSignedUrls(
      batch.map(({ folder, file }) => mediaPath(userId, folder, file)),
      SIGNED_URL_SECONDS
    );
    if (error || !data) {
      filesFailed += batch.length;
      continue;
    }
    await Promise.all(
      batch.map(async ({ folder, file }, index) => {
        const url = data[index]?.signedUrl;
        try {
          if (!url) throw new Error('no link');
          await File.downloadFileAsync(url, mediaFile(folder, file));
        } catch (downloadError) {
          console.warn('Could not download backup file', file, downloadError);
          filesFailed += 1;
        }
      })
    );
  }

  const summary = await applySnapshot(db, snapshot, (portable) => {
    const parsed = parsePortableUri(portable);
    return parsed ? mediaFile(parsed.folder as MediaFolder, parsed.file).uri : portable;
  });
  return { ...summary, filesFailed };
}
