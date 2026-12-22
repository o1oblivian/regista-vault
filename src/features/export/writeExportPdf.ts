import { File, Paths } from 'expo-file-system';
import * as LegacyFS from 'expo-file-system/legacy';

function fileUri(uri: string): string {
  return uri.startsWith('file://') ? uri : `file://${uri}`;
}

function payload(base64: string): string {
  const comma = base64.indexOf(',');
  return base64.startsWith('data:') && comma >= 0 ? base64.slice(comma + 1) : base64;
}

async function copyIntoCache(uri: string, dest: string): Promise<boolean> {
  const from = fileUri(uri);
  for (const source of from === uri ? [from] : [from, uri]) {
    try {
      await LegacyFS.copyAsync({ from: source, to: dest });
      const info = await LegacyFS.getInfoAsync(dest);
      if (info.exists && 'size' in info && (info.size ?? 0) > 0) return true;
    } catch {
      // The print module and the file module disagree about the path. Try the other form.
    }
  }
  return false;
}

/**
 * Writes the finished export to a cache file the phone can open.
 * The print module's own path is often unreadable in Expo Go, so the bytes it returned are written again.
 */
export async function writeExportPdf(uri: string | undefined, base64: string | undefined): Promise<File> {
  const file = new File(Paths.cache, `export-${Date.now()}.pdf`);
  if (base64) {
    file.create({ overwrite: true });
    await file.write(payload(base64), { encoding: 'base64' });
    if (file.exists && file.size) return file;
  }
  if (!uri) throw new Error('This export has no PDF to open.');
  const dest = fileUri(file.uri);
  if (await copyIntoCache(uri, dest)) return new File(dest);
  throw new Error('This PDF could not be opened. Print or share it to check the file.');
}

/** Opens the original PDF in the phone viewer, where it can be zoomed. */
export async function openExportPdf(file: File, title: string): Promise<void> {
  const options = { mimeType: 'application/pdf', title };
  if (!(await file.canPreview(options))) {
    throw new Error('This phone has no app that can open the PDF. Print or share it to check the file.');
  }
  await file.preview(options);
}
