import * as Print from 'expo-print';
import { Platform } from 'react-native';

/**
 * Prints a self-contained HTML document. On the web, expo-print prints the open app page, so the document is
 * printed from its own frame instead.
 */
export async function printHtml(html: string): Promise<void> {
  if (Platform.OS !== 'web') {
    await Print.printAsync({ html });
    return;
  }

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    throw new Error('This browser could not prepare the PDF.');
  }
  doc.open();
  doc.write(html);
  doc.close();
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  // The print dialog reads the iframe after this call returns.
  setTimeout(() => frame.remove(), 60_000);
}
