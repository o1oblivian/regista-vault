import { useEffect, useMemo, useState } from 'react';

import { extractFromImage } from '@/features/capture/extract/extractFromImage';
import type { ExtractedFields } from '@/features/capture/extract/parseDocumentText';
import type { Asset } from '@/types/asset';

import { suggestAsset } from './assetPicker';

const IMAGE_EXTENSION = /\.(jpe?g|png|heic|heif|webp)(\?.*)?$/i;

/** Text can only be read from a picture, not from a PDF. */
export function isReadableImage(uri: string, mimeType?: string): boolean {
  if (mimeType) return mimeType.toLowerCase().startsWith('image/');
  return IMAGE_EXTENSION.test(uri);
}

/**
 * Reads the receipt or label picture in the background and returns the item it seems to belong to, if one fits clearly.
 * Nothing is shown while the read is running, when the file is not a picture, or when the phone cannot read text. The
 * result is keyed by the file, so choosing another file drops the old suggestion at once.
 */
export function useSuggestedAsset(uri: string | null, mimeType: string | undefined, assets: readonly Asset[]): Asset | null {
  const readable = uri !== null && isReadableImage(uri, mimeType);
  const target = readable ? uri : null;
  const [read, setRead] = useState<{ uri: string; fields: ExtractedFields | null } | null>(null);

  useEffect(() => {
    if (target === null) return;
    let cancelled = false;
    void extractFromImage(target, 'receipt').then((outcome) => {
      if (!cancelled) setRead({ uri: target, fields: outcome.status === 'found' ? outcome.fields : null });
    });
    return () => {
      cancelled = true;
    };
  }, [target]);

  const fields = read !== null && read.uri === target ? read.fields : null;
  return useMemo(() => suggestAsset(assets, fields), [assets, fields]);
}
