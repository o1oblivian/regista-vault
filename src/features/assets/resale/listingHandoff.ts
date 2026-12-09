import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

import { stageForSharing } from '@/services/shareFile';

import { imageExtension, imageMime } from './listingExport';

/**
 * Copies listing text with the system clipboard.
 * The write has to start while this app is still in front. A marketplace switch does not keep an
 * in-app copy, and the web clipboard rejects a write that waits until after other awaits.
 */
export async function copyListingText(text: string): Promise<void> {
  try {
    const saved = await Clipboard.setStringAsync(text);
    if (saved) return;
  } catch (error) {
    if (Platform.OS !== 'web') throw error;
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  throw new Error('The clipboard did not keep the listing.');
}

async function materializeImage(uri: string, index: number): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const ext = imageExtension(uri);
  if (/^file:\/\//i.test(uri) && /\.(jpe?g|png|webp|heic|heif)(?:\?|#|$)/i.test(uri)) return uri;
  if (/^file:\/\//i.test(uri) || /^content:\/\//i.test(uri)) {
    return stageForSharing(uri, `listing-${index}.${ext}`);
  }
  if (!/^https?:/i.test(uri)) return null;
  const destination = new File(Paths.cache, `listing-${Date.now()}-${index}.${ext}`);
  const file = await File.downloadFileAsync(uri, destination);
  return file.uri.startsWith('file://') ? file.uri : `file://${file.uri}`;
}

async function localImages(uris: readonly string[]): Promise<string[]> {
  const files: string[] = [];
  for (let index = 0; index < uris.length; index += 1) {
    const uri = uris[index];
    if (!uri) continue;
    try {
      const local = await materializeImage(uri, index);
      if (local) files.push(local);
    } catch (error) {
      console.warn('Could not prepare a listing photo', error);
    }
  }
  return files;
}

export interface ShareOutcome {
  action: 'shared' | 'dismissed';
  attached: boolean;
}

/**
 * Shares the listing details and the selected photo.
 * iOS carries both in one sheet. Android's text share drops files and its file share drops text, so
 * the details go out first as text and the photo follows as a `content://` file through expo-sharing.
 */
export async function shareListingBundle(title: string, message: string, uris: readonly string[]): Promise<ShareOutcome> {
  const files = await localImages(uris);

  if (files[0] && Platform.OS === 'ios') {
    const result = await Share.share({ title, message, url: files[0] });
    return { action: result.action === Share.dismissedAction ? 'dismissed' : 'shared', attached: true };
  }

  const text = await Share.share({ title, message });
  if (Platform.OS === 'ios' && text.action === Share.dismissedAction) return { action: 'dismissed', attached: false };

  if (files[0] && Platform.OS === 'android' && (await Sharing.isAvailableAsync())) {
    const staged = await stageForSharing(files[0], `listing-cover.${imageExtension(files[0])}`);
    await Sharing.shareAsync(staged, { mimeType: imageMime(staged), dialogTitle: title });
    return { action: 'shared', attached: true };
  }
  return { action: 'shared', attached: false };
}
