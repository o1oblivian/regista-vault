import * as DocumentPicker from 'expo-document-picker';
import { Alert, Platform } from 'react-native';

import { errorMessage } from '@/lib/errorMessage';
import { ensureCachedFile } from '@/lib/mediaStorage';
import { ShareUnavailableError, shareFile } from '@/services/shareFile';

import { previewKind } from './documentPreview';

function fileNameOf(uri: string): string {
  return decodeURIComponent(uri.split('?')[0]?.split('/').pop() ?? 'document');
}

export interface PickedDocument {
  uri: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
}

/** Lets the user choose a PDF or image from Files / Drive. Resolves null on cancel or failure. */
export async function pickDocument(): Promise<PickedDocument | null> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      // On Android the picker's own copy sits in Expo Go's cache, which this app is refused permission
      // to read, so a PDF comes back empty. Keep the content:// grant and copy it into our cache.
      copyToCacheDirectory: Platform.OS !== 'android',
      multiple: false,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return null;
    const uri = await ensureCachedFile(asset.uri, asset.mimeType);
    return { uri, name: asset.name, mimeType: asset.mimeType, sizeBytes: asset.size };
  } catch (error) {
    Alert.alert('Could not open the file picker', errorMessage(error));
    return null;
  }
}

/** Hands a stored file to the system share sheet (the share dialog is interactive, so it is not timed out). */
export async function shareDocument(uri: string, mimeType?: string): Promise<void> {
  try {
    await shareFile({ uri, fileName: fileNameOf(uri), mimeType: mimeType ?? 'application/octet-stream', dialogTitle: 'Share document' });
  } catch (error) {
    if (error instanceof ShareUnavailableError) {
      Alert.alert('Cannot share file', 'Sharing is not available on this device.');
      return;
    }
    Alert.alert('Could not share file', errorMessage(error));
  }
}

export function isPdfDocument(uri: string, mimeType?: string): boolean {
  return previewKind(uri, mimeType) === 'pdf';
}

export function isImageDocument(uri: string, mimeType?: string): boolean {
  return previewKind(uri, mimeType) === 'image';
}
