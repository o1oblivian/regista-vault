import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import { Alert } from 'react-native';

import { errorMessage } from '@/lib/errorMessage';
import { withTimeout } from '@/lib/withTimeout';

import { isPdfDocument } from './documents';

function imageMimeType(uri: string, mimeType?: string): string {
  if (mimeType?.startsWith('image/')) return mimeType;
  return /\.png$/i.test(uri) ? 'image/png' : 'image/jpeg';
}

/** iOS web views cannot load local files, so the image is inlined as base64. */
async function imageHtml(uri: string, mimeType?: string): Promise<string> {
  const base64 = await withTimeout(() => new File(uri).base64(), 'print.readImage');
  return `<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;display:flex;align-items:center;justify-content:center;">
<img src="data:${imageMimeType(uri, mimeType)};base64,${base64}" style="max-width:100%;max-height:100vh;object-fit:contain;" />
</body></html>`;
}

/**
 * Opens the system print dialog for a stored document. Both platforms offer "Save as PDF" there,
 * which is how the file becomes a PDF. The dialog is interactive, so printing itself is not timed out.
 */
export async function printDocument(uri: string, mimeType?: string): Promise<void> {
  try {
    if (isPdfDocument(uri, mimeType)) {
      await Print.printAsync({ uri });
    } else {
      await Print.printAsync({ html: await imageHtml(uri, mimeType) });
    }
  } catch (error) {
    const message = errorMessage(error);
    // iOS rejects when the print sheet is dismissed without printing; that is not a failure.
    if (/did not complete|cancel/i.test(message)) return;
    Alert.alert('Could not print', message);
  }
}
