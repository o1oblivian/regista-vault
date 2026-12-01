import * as DocumentPicker from 'expo-document-picker';
import { Alert } from 'react-native';

import { ShareUnavailableError, shareFile } from '@/services/shareFile';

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
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return null;
    return { uri: asset.uri, name: asset.name, mimeType: asset.mimeType, sizeBytes: asset.size };
  } catch (error) {
    Alert.alert('Could not open the file picker', error instanceof Error ? error.message : String(error));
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
    Alert.alert('Could not share file', error instanceof Error ? error.message : String(error));
  }
}

export function isPdfDocument(uri: string, mimeType?: string): boolean {
  return mimeType ? mimeType === 'application/pdf' : /\.pdf$/i.test(uri);
}

export function isImageDocument(uri: string, mimeType?: string): boolean {
  return mimeType ? mimeType.startsWith('image/') : /\.(jpe?g|png|heic|webp)$/i.test(uri);
}
