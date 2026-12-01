import { File, Paths } from 'expo-file-system';

import { createId } from '@/lib/ids';
import { withTimeout } from '@/lib/with-timeout';
import type { Asset, VaultDocument } from '@/types/asset';

import { imageMimeType, isoFromTimestamp } from './format';
import { fingerprintFile } from './hashing';
import type { Attachment } from './types';

/** The Vault documents plus the asset's primary receipt when it has no matching document row. */
export async function gatherAttachments(asset: Asset, documents: readonly VaultDocument[]): Promise<Attachment[]> {
  const entries = documents.map((document) => ({
    kind: document.kind,
    title: document.title,
    fileUri: document.fileUri,
    filedOn: isoFromTimestamp(document.createdAt),
  }));
  if (asset.receiptUrl && !entries.some((entry) => entry.fileUri === asset.receiptUrl)) {
    entries.push({
      kind: 'receipt',
      title: `${asset.name} receipt`,
      fileUri: asset.receiptUrl,
      filedOn: asset.purchaseDate,
    });
  }
  return Promise.all(entries.map(async (entry) => ({ ...entry, fingerprint: await fingerprintFile(entry.fileUri) })));
}

/** An image usable inside the PDF's HTML: inlined as base64 because iOS web views cannot read local files. */
export async function plateImageSource(uri: string): Promise<string | null> {
  try {
    let file = new File(uri);
    if (!uri.startsWith('file://')) {
      const cached = new File(Paths.cache, `${createId('dossier-photo')}.jpg`);
      file = await withTimeout(() => File.downloadFileAsync(uri, cached), 'dossier.downloadPhoto');
    }
    const base64 = await withTimeout(() => file.base64(), 'dossier.readPhoto');
    return `data:${imageMimeType(file.uri)};base64,${base64}`;
  } catch (error) {
    console.warn('Could not embed the asset photo in the dossier', error);
    return uri.startsWith('http') ? uri : null;
  }
}
