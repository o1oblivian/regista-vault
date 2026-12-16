import { optionalModule } from '@/lib/optionalModule';

const loadStoreReview = optionalModule(() => require('expo-store-review') as typeof import('expo-store-review'));

/**
 * Asks the system to show its rating box. The system decides whether it appears (it limits how often) and gives no
 * answer about what the person did, so this only reports whether the request was made. A build without the native
 * part, or a phone that cannot show the box, quietly does nothing.
 */
export async function requestStoreReview(): Promise<boolean> {
  const storeReview = loadStoreReview();
  if (!storeReview) return false;
  try {
    if (!(await storeReview.isAvailableAsync())) return false;
    await storeReview.requestReview();
    return true;
  } catch (error) {
    console.warn('[review] could not ask for a rating', error);
    return false;
  }
}
