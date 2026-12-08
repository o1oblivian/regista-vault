import { todayIso } from '@/lib/dates';
import { optionalModule } from '@/lib/optionalModule';
import { withTimeout } from '@/lib/with-timeout';

import { isEmptyExtraction, parseDocumentText, type DocumentKindHint, type ExtractedFields } from './parseDocumentText';

/** Reading is a convenience, so it is cut off well before it could feel like the app is stuck. */
export const OCR_TIMEOUT_MS = 12_000;

/**
 * How a read turned out. Only `found` carries fields; every other state means "carry on by hand", and none of them is
 * an error the owner has to deal with.
 */
export type ExtractionOutcome =
  | { status: 'found'; fields: ExtractedFields }
  | { status: 'none' }
  | { status: 'unavailable' }
  | { status: 'failed' };

/** Turns an image file into text. Injected so the reading logic runs (and is tested) without a phone. */
export type RecognizeText = (uri: string) => Promise<string>;

type MlKit = typeof import('@react-native-ml-kit/text-recognition');

// Native-backed: absent from Expo Go and the web preview, so it is loaded lazily and its absence just turns reading off.
const getMlKit = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('@react-native-ml-kit/text-recognition') as MlKit
);

/** The phone's own text reader, or null where there is none. */
export function deviceRecognizer(): RecognizeText | null {
  const recognizer = getMlKit()?.default;
  if (!recognizer || typeof recognizer.recognize !== 'function') return null;
  return async (uri) => (await recognizer.recognize(uri)).text;
}

/**
 * Reads a photo of a receipt, invoice or label and returns whatever it clearly says. It never throws and never
 * waits longer than `OCR_TIMEOUT_MS`, so a slow or broken reader costs the owner nothing but the prefill.
 */
export async function extractFromImage(
  uri: string,
  kind: DocumentKindHint,
  recognize: RecognizeText | null = deviceRecognizer(),
  today: string = todayIso(),
  timeoutMs: number = OCR_TIMEOUT_MS
): Promise<ExtractionOutcome> {
  if (!recognize) return { status: 'unavailable' };
  try {
    const text = await withTimeout(() => recognize(uri), 'ocr.recognize', timeoutMs);
    const fields = parseDocumentText(text, kind, { today });
    return isEmptyExtraction(fields) ? { status: 'none' } : { status: 'found', fields };
  } catch (error) {
    console.log('Could not read the image', error);
    return { status: 'failed' };
  }
}
