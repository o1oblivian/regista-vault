import { Directory, File, Paths } from 'expo-file-system';
import * as LegacyFS from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { errorMessage } from './errorMessage';
import { fileAccessRefused } from './fileAccess';
import { createId } from './ids';
import { withTimeout } from './withTimeout';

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

function fileUri(uri: string): string {
  if (uri.startsWith('file://') || uri.startsWith('content:') || uri.startsWith('http://') || uri.startsWith('https://')) return uri;
  return `file://${uri}`;
}

/**
 * Copies a `content://` grant into this app's own cache while the picker still allows the read.
 * Android's document picker copies into Expo Go's cache instead, and this app is then refused
 * permission on that copy, so a PDF receipt comes back with no words at all.
 * A `file://` address is returned unchanged.
 */
export async function ensureCachedFile(uri: string, mimeType?: string): Promise<string> {
  if (Platform.OS === 'web' || !uri.startsWith('content:')) return uri;
  const extension = resolveExtension(uri, mimeType).replace(/[^a-z0-9]/gi, '') || 'bin';
  const destination = new File(Paths.cache, `picked-${createId('m')}.${extension}`);
  try {
    const bytes = await readGrantedBytes(uri);
    destination.create({ overwrite: true, intermediates: true });
    await destination.write(bytes);
    return fileUri(destination.uri);
  } catch (error) {
    console.warn('Could not copy the picked file into the cache', error);
    return uri;
  }
}

/** Bytes of a URI the picker just handed over. A refused new-API read falls through to the older reader. */
async function readGrantedBytes(uri: string): Promise<Uint8Array> {
  const from = fileUri(uri);
  try {
    return await new File(from).bytes();
  } catch (error) {
    if (!uri.startsWith('content:') && !fileAccessRefused(error)) throw error;
  }
  const base64 = await withTimeout(
    () => LegacyFS.readAsStringAsync(from, { encoding: LegacyFS.EncodingType.Base64 }),
    'media.read.legacy'
  );
  return base64ToBytes(base64);
}

async function copyToDestination(sourceUri: string, destination: File): Promise<void> {
  const from = fileUri(sourceUri);
  try {
    await new File(from).copy(destination);
    return;
  } catch (error) {
    if (!fileAccessRefused(error)) throw error;
  }
  // The legacy copier still opens a content:// stream the newer File.copy refuses.
  await LegacyFS.copyAsync({ from, to: fileUri(destination.uri) });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x1000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(index, index + step)));
  }
  return globalThis.btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = globalThis.atob(base64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/**
 * Base64 of a local file. A `content://` address is copied into the cache first.
 * `File.base64()` is synchronous, so a permission failure falls through to the legacy reader.
 */
export async function readLocalBase64(uri: string): Promise<string> {
  if (Platform.OS === 'web') return new File(fileUri(uri)).base64();
  return bytesToBase64(await readLocalBytes(uri));
}

/** Writes bytes into the cache and returns the new `file://` URI. On the web, a data URL. */
export async function writeCacheFile(bytes: Uint8Array, extension: string): Promise<string> {
  const safe = extension.replace(/[^a-z0-9]/gi, '') || 'bin';
  if (Platform.OS === 'web') return `data:application/octet-stream;base64,${bytesToBase64(bytes)}`;
  try {
    const destination = new File(Paths.cache, `picked-${createId('m')}.${safe}`);
    const uri = fileUri(destination.uri);
    await withTimeout(
      () => LegacyFS.writeAsStringAsync(uri, bytesToBase64(bytes), { encoding: LegacyFS.EncodingType.Base64 }),
      'media.write'
    );
    return uri;
  } catch (error) {
    throw new Error(`Could not write a temporary file on this phone. ${errorMessage(error)}`);
  }
}

/** The bytes of a local file. A `content://` address is copied into the cache first. */
export async function readLocalBytes(uri: string): Promise<Uint8Array> {
  if (Platform.OS === 'web') {
    // The browser picker hands back a blob: address. Fetch reads that; a filesystem File cannot.
    const response = await fetch(uri);
    if (!response.ok) throw new Error('Could not read that file.');
    return new Uint8Array(await response.arrayBuffer());
  }
  const readable = await ensureCachedFile(uri);
  return readGrantedBytes(readable);
}

/**
 * Copies `sourceUri` into permanent storage and returns the new `file://` URI.
 * An external `content://` address is cached first. If `File.copy` then refuses it, the legacy
 * copier is used. A permission failure after that keeps the cached file instead of rejecting the save.
 */
export async function persistMedia(
  sourceUri: string,
  folder: MediaFolder,
  mimeType?: string
): Promise<string> {
  // The browser preview has no document folder; the picked file's own address stays valid for the session.
  if (Platform.OS === 'web') return sourceUri;
  let readable: string;
  try {
    readable = await ensureCachedFile(sourceUri, mimeType);
  } catch (error) {
    throw new Error(`Could not read the picked file. ${errorMessage(error)}`);
  }
  let destination: File;
  try {
    destination = new File(ensureFolder(folder), `${createId('m')}.${resolveExtension(readable, mimeType)}`);
  } catch (error) {
    throw new Error(`Could not save the file on this phone. ${errorMessage(error)}`);
  }
  try {
    await withTimeout(() => copyToDestination(readable, destination), `media.copy:${folder}`);
  } catch (error) {
    if (fileAccessRefused(error)) {
      console.warn('Could not copy the file into documents; keeping the readable copy', error);
      return readable.startsWith('file:') ? readable : sourceUri;
    }
    throw new Error(`Could not save the file on this phone. ${errorMessage(error)}`);
  }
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
