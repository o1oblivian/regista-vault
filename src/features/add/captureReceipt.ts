import { router } from 'expo-router';

import { acquireImage } from '@/features/media/acquireImage';

/**
 * Asks whether to take a photo or pick one from the library, then opens the document form with it ready to
 * file in the Vault. Cancelling leaves the person where they were.
 */
export async function captureReceipt(): Promise<void> {
  // acquireImage reports its own failures with an alert and resolves to null, so it never rejects.
  const image = await acquireImage('Add a receipt', { quality: 0.9 });
  if (!image) return;

  router.replace({
    pathname: '/document/new',
    params: {
      fileUri: image.uri,
      kind: 'receipt',
      ...(image.mimeType ? { mimeType: image.mimeType } : {}),
      ...(image.sizeBytes ? { sizeBytes: String(image.sizeBytes) } : {}),
    },
  });
}
