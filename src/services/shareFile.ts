import { File, Paths } from 'expo-file-system';

import { optionalModule } from '@/lib/optionalModule';
import { withTimeout } from '@/lib/with-timeout';

/**
 * `expo-sharing`, or null when this build does not include its native part. Importing it at the top of a
 * file would take the whole screen down at load time; going through here lets a missing module become a
 * message the caller can handle (usually by falling back to the print and preview sheet).
 */
const getSharing = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-sharing') as typeof import('expo-sharing')
);

/** Sharing is not possible on this device or build. Callers fall back to something else, or tell the owner. */
export class ShareUnavailableError extends Error {
  constructor() {
    super('Sharing is not available on this device.');
    this.name = 'ShareUnavailableError';
  }
}

function cleanFileName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned === '' ? 'regista-file' : cleaned;
}

/** A file URI Android's share sheet accepts: always `file://`-prefixed. */
export function toFileUri(uri: string): string {
  return uri.startsWith('file://') ? uri : `file://${uri}`;
}

/**
 * Copies a file into the app's cache directory under a plain name and returns the new `file://` URI.
 * Android refuses to hand a file to another app ("Not allowed to read file under given URL") unless it sits in a
 * directory the app shares, such as the cache. The copy is checked to exist and not be empty before it is
 * returned; if the copy cannot be made the error is thrown, because sharing the original would fail the same way.
 */
export async function stageForSharing(uri: string, fileName: string): Promise<string> {
  const source = new File(toFileUri(uri));
  if (!source.exists) throw new Error('The file to share could not be found. Create it again and retry.');

  const target = new File(Paths.cache, `share-${cleanFileName(fileName)}`);
  if (target.exists) target.delete();
  try {
    await source.copy(target);
  } catch (copyError) {
    console.warn('Copy for sharing failed; writing the bytes instead', copyError);
    target.create({ overwrite: true });
    await target.write(await withTimeout(() => source.bytes(), 'share.readSource'));
  }

  const staged = new File(toFileUri(target.uri));
  if (!staged.exists || !staged.size) throw new Error('The file to share could not be prepared.');
  return toFileUri(target.uri);
}
export interface ShareFileOptions {
  uri: string;
  /** The name the file is shared under, such as `records-pack.pdf`. */
  fileName: string;
  mimeType: string;
  /** iOS uniform type identifier, such as `com.adobe.pdf`. */
  uti?: string;
  dialogTitle: string;
}

/**
 * Hands a file to the system share sheet, via a cache copy. Throws `ShareUnavailableError` when there is
 * nothing to share with. The sheet is interactive, so the share call itself is not put under a timeout.
 */
export async function shareFile({ uri, fileName, mimeType, uti, dialogTitle }: ShareFileOptions): Promise<void> {
  const sharing = getSharing();
  if (!sharing || !(await withTimeout(() => sharing.isAvailableAsync(), 'sharing.isAvailable'))) {
    throw new ShareUnavailableError();
  }
  const shareableUri = await stageForSharing(uri, fileName);
  await sharing.shareAsync(shareableUri, { mimeType, UTI: uti, dialogTitle });
}
