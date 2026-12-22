import * as Print from 'expo-print';
import { AppState } from 'react-native';

import { openExportPdf, writeExportPdf } from './writeExportPdf';

interface NativePdfRequest {
  title: string;
  uri?: string;
  base64?: string;
  canShare: boolean;
}

const PRINT_DISMISSED = /cancel|dismiss|did not (start|complete)|not (start|complete)/i;

/** Waits until the owner comes back from the PDF viewer. */
function waitUntilBack(): Promise<void> {
  return new Promise((resolve) => {
    let left = AppState.currentState !== 'active';
    const timer = setTimeout(() => {
      if (!left) {
        subscription.remove();
        resolve();
      }
    }, 2500);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        left = true;
        return;
      }
      if (!left) return;
      clearTimeout(timer);
      subscription.remove();
      resolve();
    });
  });
}

/** Opens the original PDF file. No extra in-app screen sits in front of it. */
export async function openNativePdf(request: NativePdfRequest): Promise<'share' | 'print' | 'cancel'> {
  const file = await writeExportPdf(request.uri, request.base64);
  try {
    await openExportPdf(file, request.title);
    await waitUntilBack();
  } catch {
    try {
      await Print.printAsync({ uri: file.uri });
    } catch (error) {
      if (!(error instanceof Error) || !PRINT_DISMISSED.test(error.message)) throw error;
      return 'cancel';
    }
  }
  return request.canShare ? 'share' : 'print';
}
