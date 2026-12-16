import { File, UploadType } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { enforceSampleDismissal } from '@/db/repositories/sampleItems';
import { errorMessage } from '@/lib/errorMessage';
import { mediaFile, type MediaFolder } from '@/lib/mediaStorage';
import { optionalModule } from '@/lib/optionalModule';
import { getSupabase } from '@/services/supabase/client';

import { isOfflineError } from '../sync/syncEngine';
import {
  backupKeyBytes,
  createBackupKey,
  openSnapshot,
  parseEnvelope,
  sealSnapshot,
  type BackupEnvelope,
} from './backupCrypto';
import {
  SnapshotError,
  applySnapshot,
  cloudMediaName,
  parsePortableUri,
  parseSnapshot,
  portableMediaRefs,
  readSnapshot,
  withCloudMediaNames,
  type RestoreSummary,
  type Snapshot,
} from './snapshot';

const loadImageManipulator = optionalModule(
  () => require('expo-image-manipulator') as typeof import('expo-image-manipulator')
);

/** Longest edge of a backed-up photo. Enough to see the item or read the paper, small enough to store. */
const PAPER_EDGE = 1600;
const PAPER_QUALITY = 0.6;
const UPLOAD_BATCH = 3;
const IMAGE_FILE = /\.(jpe?g|png|heic|heif|webp|gif|bmp)$/i;

/** Private Storage bucket. Each person can only reach their own folder. See migration 0006. */
const BUCKET = 'vault-backups';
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
  /** Files that were already in the backup from an earlier run, so nothing was sent for them. */
  filesAlreadySaved: number;
  filesFailed: number;
  /** Files named in the backup that are not in this phone's media folder. */
  filesMissing: number;
  /** The first upload error, so a retry can be diagnosed. Empty when every file went up. */
  fileError: string | null;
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
  return `${userId}/backup.json`;
}

/** A sentence for the backup buttons. Offline and a missing sign-in are named; other failures stay as the server said them. */
export function backupErrorMessage(error: unknown): string {
  if (!getSupabase()) return 'Sign in to enable cloud backup.';
  if (isOfflineError(error)) return 'You are offline. Connect to the internet, then try again.';
  const text = errorMessage(error);
  if (/jwt|not authenticated|auth session missing|unauthorized/i.test(text)) return 'Sign in to enable cloud backup.';
  return text;
}

async function requireAccount(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new SnapshotError('Sign in to enable cloud backup.');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new SnapshotError('Sign in to enable cloud backup.');
}

/** The account's backup key, created on the first backup and kept in the signed-in profile so another phone can restore. */
async function accountKey(): Promise<Uint8Array> {
  const supabase = getSupabase();
  if (!supabase) throw new SnapshotError('Sign in to enable cloud backup.');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new SnapshotError('Sign in to enable cloud backup.');
  const existing = data.user.user_metadata?.backup_key;
  if (typeof existing === 'string' && existing.length > 0) return backupKeyBytes(existing);
  const created = await createBackupKey();
  const { error: updateError } = await supabase.auth.updateUser({ data: { backup_key: created } });
  if (updateError) throw updateError;
  return backupKeyBytes(created);
}

function mediaPath(userId: string, folder: string, file: string): string {
  return `${userId}/media/${folder}/${file}`;
}

function contentTypeOf(file: string): string {
  return CONTENT_TYPES[file.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

/**
 * Sends one local file. The Storage client on a phone drops a raw byte array, so the file is uploaded
 * from disk through a signed URL. The browser can send a Blob, which that client does accept.
 */
async function putMedia(local: File, path: string): Promise<void> {
  const contentType = contentTypeOf(local.name || path);
  const bucket = storage();
  if (Platform.OS === 'web') {
    const { error } = await bucket.upload(path, new Blob([await local.arrayBuffer()], { type: contentType }), {
      contentType,
      upsert: true,
    });
    if (error) throw error;
    return;
  }

  const { data, error } = await bucket.createSignedUploadUrl(path, { upsert: true });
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

/** Names already uploaded for one media folder. A missing folder is an empty backup, not an error. */
async function listUploaded(userId: string, folder: MediaFolder): Promise<Set<string>> {
  const names = new Set<string>();
  const bucket = storage();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket.list(`${userId}/media/${folder}`, { limit: 1000, offset });
    if (error) {
      if (/not found/i.test(error.message)) return names;
      throw error;
    }
    for (const entry of data ?? []) names.add(entry.name);
    if (!data || data.length < 1000) return names;
  }
}

/** Shrinks an item, receipt or warranty photo to a JPEG. PDFs stay as they are. A failure uploads the original. */
async function compressPaper(local: File): Promise<File> {
  if (!IMAGE_FILE.test(local.name)) return local;
  const manipulator = loadImageManipulator();
  if (!manipulator) return local;
  try {
    const opened = await manipulator.ImageManipulator.manipulate(local.uri).renderAsync();
    const longest = Math.max(opened.width, opened.height);
    const source =
      longest > PAPER_EDGE
        ? manipulator.ImageManipulator.manipulate(local.uri).resize(
            opened.width >= opened.height ? { width: PAPER_EDGE } : { height: PAPER_EDGE }
          )
        : manipulator.ImageManipulator.manipulate(local.uri);
    const rendered = await source.renderAsync();
    const saved = await rendered.saveAsync({ format: manipulator.SaveFormat.JPEG, compress: PAPER_QUALITY });
    return new File(saved.uri);
  } catch (error) {
    console.warn('Could not compress a receipt, uploading the original', error);
    return local;
  }
}

/** Deletes the compressed copy once it is uploaded, unless it is the original file itself. */
function deleteTempCopy(temp: File, original: File): void {
  if (temp.uri === original.uri) return;
  try {
    if (temp.exists) temp.delete();
  } catch {
    // A leftover cache file is cleaned up by the system.
  }
}

interface PaperUpload {
  uploaded: number;
  already: number;
  failed: number;
  missing: number;
  error: string | null;
  names: Map<string, string>;
}

/** Uploads every photo and document the snapshot names. Images are compressed. Papers stay as they are. */
async function uploadPapers(userId: string, snapshot: Snapshot): Promise<PaperUpload> {
  const refs = portableMediaRefs(snapshot);
  const uploaded = new Map<MediaFolder, Set<string>>();
  const names = new Map<string, string>();
  let filesUploaded = 0;
  let filesAlready = 0;
  let filesFailed = 0;
  let filesMissing = 0;
  let fileError: string | null = null;

  const one = async (ref: string) => {
    const parsed = parsePortableUri(ref);
    if (!parsed) return;
    const folder = parsed.folder as MediaFolder;
    try {
      if (!uploaded.has(folder)) uploaded.set(folder, await listUploaded(userId, folder));
      const cloudName = cloudMediaName(parsed.file);
      if (uploaded.get(folder)?.has(cloudName)) {
        names.set(ref, `media://${folder}/${cloudName}`);
        filesAlready += 1;
        return;
      }
      const local = mediaFile(folder, parsed.file);
      if (!local.exists) {
        filesMissing += 1;
        return;
      }
      const compressed = await compressPaper(local);
      const storedName = compressed.uri === local.uri ? parsed.file : cloudName;
      try {
        await putMedia(compressed, mediaPath(userId, folder, storedName));
        uploaded.get(folder)?.add(storedName);
        names.set(ref, `media://${folder}/${storedName}`);
        filesUploaded += 1;
        if (storedName !== parsed.file) {
          const { error } = await storage().remove([mediaPath(userId, folder, parsed.file)]);
          if (error && !/not found/i.test(error.message)) console.warn('Could not remove the original upload', parsed.file, error);
        }
      } finally {
        deleteTempCopy(compressed, local);
      }
    } catch (error) {
      console.warn('Could not upload backup file', parsed.file, error);
      filesFailed += 1;
      fileError ??= errorMessage(error);
    }
  };

  for (let start = 0; start < refs.length; start += UPLOAD_BATCH) {
    await Promise.all(refs.slice(start, start + UPLOAD_BATCH).map((ref) => one(ref)));
  }

  return { uploaded: filesUploaded, already: filesAlready, failed: filesFailed, missing: filesMissing, error: fileError, names };
}

export async function getBackupInfo(userId: string): Promise<BackupInfo> {
  const { data, error } = await storage().list(userId, { search: 'backup.json', limit: 1 });
  if (error) throw error;
  const entry = data?.find((item) => item.name === 'backup.json');
  const stamp = entry?.updated_at ?? entry?.created_at;
  return { lastBackupAt: stamp ? new Date(stamp).getTime() : null };
}

/** Downloads the backup envelope so the restore prompt can name its date and item count. Null when there is none. */
export async function fetchBackupEnvelope(userId: string): Promise<BackupEnvelope | null> {
  await requireAccount();
  const bucket = storage();
  const { data: signed, error: signError } = await bucket.createSignedUrl(snapshotPath(userId), SIGNED_URL_SECONDS);
  if (signError || !signed) return null;
  const response = await fetch(signed.signedUrl);
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new SnapshotError('Could not download the backup. Try again.');
  return parseEnvelope(await response.json());
}

/** Saves every item, its photos, its records and its documents. Images are compressed before they are uploaded. */
export async function backupNow(db: SQLiteDatabase, userId: string): Promise<BackupResult> {
  await requireAccount();
  const snapshot = await readSnapshot(db);
  const key = accountKey();
  const papers = await uploadPapers(userId, snapshot);
  const envelope = await sealSnapshot(await key, withCloudMediaNames(snapshot, papers.names));

  const { error } = await storage().upload(snapshotPath(userId), JSON.stringify(envelope), {
    contentType: 'application/json',
    upsert: true,
  });
  if (error) throw error;

  return {
    items: snapshot.tables.assets.length,
    filesUploaded: papers.uploaded,
    filesAlreadySaved: papers.already,
    filesFailed: papers.failed,
    filesMissing: papers.missing,
    fileError: papers.error,
  };
}

/** Brings `envelope` back, merging it with what is on this phone (see `applySnapshot` for the rules). */
export async function restoreBackup(db: SQLiteDatabase, userId: string, envelope: BackupEnvelope): Promise<RestoreResult> {
  await requireAccount();
  const bucket = storage();
  const snapshot = parseSnapshot(await openSnapshot(await accountKey(), envelope));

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
  await enforceSampleDismissal(db);
  return { ...summary, filesFailed };
}
