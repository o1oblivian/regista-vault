import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { createId } from './ids';
import { withTimeout } from './with-timeout';

/**
 * Durable media storage. Pickers and the camera hand back files in the cache
 * directory, which the OS may purge, so anything the user keeps is copied into
 * the app's document directory and only that `file://` URI is stored in SQLite.
 */
export type MediaFolder = 'photos' | 'receipts' | 'documents';

const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function resolveExtension(sourceUri: string, mimeType?: string): string {
  const fromUri = /\.([a-z0-9]{2,5})(?:\?.*)?$/i.exec(sourceUri)?.[1];
  if (fromUri) return fromUri.toLowerCase();
  return (mimeType && MIME_EXTENSIONS[mimeType]) || 'bin';
}

function ensureFolder(folder: MediaFolder): Directory {
  const directory = new Directory(Paths.document, 'gearos', folder);
  directory.create({ idempotent: true, intermediates: true });
  return directory;
}

/** The file `name` inside the media `folder`, creating the folder when needed. It may not exist yet. */
export function mediaFile(folder: MediaFolder, name: string): File {
  return new File(ensureFolder(folder), name);
}

/** Copies `sourceUri` into permanent storage and returns the new `file://` URI. */
export async function persistMedia(
  sourceUri: string,
  folder: MediaFolder,
  mimeType?: string
): Promise<string> {
  // The browser preview has no document folder; the picked file's own address stays valid for the session.
  if (Platform.OS === 'web') return sourceUri;
  const destination = new File(ensureFolder(folder), `${createId('m')}.${resolveExtension(sourceUri, mimeType)}`);
  await withTimeout(() => new File(sourceUri).copy(destination), `media.copy:${folder}`);
  return destination.uri;
}

/**
 * Downloads a remote image into permanent storage so it works offline. Resolves with the
 * `file://` URI, or with the original URL when the download fails (the image then keeps
 * loading from the network and the cache).
 */
export async function downloadPhotoOrKeepUrl(url: string): Promise<string> {
  if (Platform.OS === 'web') return url;
  try {
    const destination = new File(ensureFolder('photos'), `${createId('m')}.jpg`);
    const file = await withTimeout(() => File.downloadFileAsync(url, destination), 'media.download:photos');
    return file.uri;
  } catch (error) {
    console.warn('Could not download catalog photo; keeping the remote URL', error);
    return url;
  }
}

/**
 * Best-effort cleanup. A missing file is fine; failures are logged, never thrown.
 * Only local files are touched, so a photo that is a remote URL is left alone.
 */
export function deleteMedia(uri: string | undefined): void {
  if (!uri?.startsWith('file://')) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('Could not delete media file', uri, error);
  }
}

/**
 * Whether the file behind a stored address is really on this device. A remote address, and anything this check
 * cannot answer, counts as present so a failed check never hides a good file. A record can outlive its file after a
 * reinstall, a restore or a sync from another phone, so counts of "receipt on file" should ask this.
 */
export function isFileOnDevice(uri: string | undefined): boolean {
  if (!uri) return false;
  if (Platform.OS === 'web' || !uri.startsWith('file://')) return true;
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
}

/** Total bytes used by everything Regista has stored, or 0 when nothing has been saved yet. */
export function getMediaStorageBytes(): number {
  if (Platform.OS === 'web') return 0;
  try {
    const root = new Directory(Paths.document, 'gearos');
    return root.exists ? (root.size ?? 0) : 0;
  } catch {
    return 0;
  }
}
