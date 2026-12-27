import { File, Paths } from 'expo-file-system';
import * as LegacyFS from 'expo-file-system/legacy';
import * as Print from 'expo-print';

import { confirmExportPdf } from '@/features/export/previewExportPdf';
import { optionalModule } from '@/lib/optionalModule';
import { withTimeout } from '@/lib/withTimeout';

/**
 * `expo-sharing`, or null when this build does not include its native part. Importing it at the top of a
 * file would take the whole screen down at load time; going through here lets a missing module become a
 * message the caller can handle (usually by falling back to the print and preview sheet).
 */
const getSharing = optionalModule(
  () => require('expo-sharing') as typeof import('expo-sharing')
);

/** Sharing is not possible on this device or build. Callers fall back to the print preview. */
export class ShareUnavailableError extends Error {
  constructor() {
    super('Sharing is not available in this build. In Expo Go, the print preview opens instead.');
    this.name = 'ShareUnavailableError';
  }
}

/** The PDF was rendered, but neither the modern nor the legacy file API could see it to hand to the share sheet. */
export class ShareFileMissingError extends Error {
  constructor() {
    super('The file to share could not be found. Create it again and retry.');
    this.name = 'ShareFileMissingError';
  }
}

const PRINT_DISMISSED = /cancel|dismiss|did not (start|complete)|not (start|complete)/i;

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
async function legacyCopy(from: string, to: string): Promise<boolean> {
  try {
    await LegacyFS.copyAsync({ from, to });
    const info = await LegacyFS.getInfoAsync(to);
    return info.exists && 'size' in info && (info.size ?? 0) > 0;
  } catch (error) {
    console.warn('Legacy copy for sharing failed', error);
    return false;
  }
}

/**
 * Copies a file into the app cache under a plain, unique name and returns the new `file://` URI.
 * `printToFileAsync` often returns a path the modern File API cannot see (especially in Expo Go). When that
 * happens the legacy file API copies it. The copy is checked to exist and not be empty before it is returned.
 */
export async function stageForSharing(uri: string, fileName: string): Promise<string> {
  const name = `share-${Date.now()}-${cleanFileName(fileName)}`;
  const fileUri = toFileUri(uri);
  const target = new File(Paths.cache, name);

  const source = new File(fileUri);
  if (source.exists) {
    try {
      if (target.exists) target.delete();
      await source.copy(target);
      const staged = new File(toFileUri(target.uri));
      if (staged.exists && staged.size) return toFileUri(target.uri);
    } catch (error) {
      console.warn('Copy for sharing failed; trying the legacy file API', error);
    }
  }

  const cacheDir = LegacyFS.cacheDirectory;
  if (cacheDir) {
    const dest = `${cacheDir}${name}`;
    if ((await legacyCopy(fileUri, dest)) || (fileUri !== uri && (await legacyCopy(uri, dest)))) {
      return toFileUri(dest);
    }
  }

  throw new ShareFileMissingError();
}
export interface ShareFileOptions {
  uri: string;
  /** PDF bytes from `printToFileAsync`, used when the print file cannot be read back for the preview. */
  base64?: string;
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
  let available = false;
  if (sharing) {
    try {
      available = await withTimeout(() => sharing.isAvailableAsync(), 'sharing.isAvailable', 5_000);
    } catch (error) {
      console.warn('Could not check sharing availability; using the print dialog instead', error);
    }
  }
  if (!sharing || !available) throw new ShareUnavailableError();
  const shareableUri = await stageForSharing(uri, fileName);
  await sharing.shareAsync(shareableUri, { mimeType, UTI: uti, dialogTitle });
}

async function printPdf(uri: string): Promise<void> {
  try {
    await Print.printAsync({ uri });
  } catch (printError) {
    if (printError instanceof Error && PRINT_DISMISSED.test(printError.message)) return;
    throw printError;
  }
}

/**
 * Shares the PDF straight away and runs the print dialog when sharing is not possible in this build. No viewer
 * opens first, so one tap leads to one system dialog. Resolves true once the share sheet or the print dialog ran.
 */
export async function shareOrPrintPdf(options: ShareFileOptions): Promise<boolean> {
  try {
    await shareFile(options);
    return true;
  } catch (error) {
    if (!(error instanceof ShareUnavailableError) && !(error instanceof ShareFileMissingError)) throw error;
    await printPdf(options.uri);
    return true;
  }
}

/**
 * Opens the original PDF so it can be zoomed and checked, then shares or prints it. Closing leaves the
 * file unsent. When this build cannot share (Expo Go, or a print file the share sheet cannot see), print opens
 * on the same file instead of failing with "file could not be found".
 * Resolves true when the owner shared or printed it, and false when they closed the preview.
 */
export async function sharePdf(options: ShareFileOptions): Promise<boolean> {
  const choice = await confirmExportPdf({
    title: options.dialogTitle,
    uri: options.uri,
    base64: options.base64,
    canShare: true,
  });
  if (choice === 'cancel') return false;
  if (choice === 'print') {
    await printPdf(options.uri);
    return true;
  }
  return shareOrPrintPdf(options);
}
