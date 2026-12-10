import type { RecognizeText } from '@/features/capture/extract/extractFromImage';
import { labelHasIdentity, parseLabelText, trimLabelText } from '@/features/catalog/online/labelText';
import { withTimeout } from '@/lib/with-timeout';

/** The longest a scan waits for the camera to hand over a photo. A full-size still can take a few seconds. */
export const PHOTO_LIMIT_MS = 6000;
/** The longest a scan waits for the phone's text reader once it has the photo. */
export const OCR_LIMIT_MS = 5000;

/** Takes one photo of what the camera sees. */
export type TakeStill = () => Promise<{ uri?: string } | null | undefined>;

/**
 * How a label read ended.
 * - `read`: the photo was read and some text came back.
 * - `empty`: the photo was read and there was no text in it.
 * - `no-photo`: the camera answered without a photo.
 * - `photo-failed`: the camera refused the photo, or never answered.
 * - `read-failed`: the phone's text reader failed, or never answered.
 */
export type LabelReadStatus = 'read' | 'empty' | 'no-photo' | 'photo-failed' | 'read-failed';

export interface LabelRead {
  status: LabelReadStatus;
  /** The text read, trimmed. Empty unless `status` is `read`. */
  text: string;
  /** Milliseconds the photo and the text reader took, for the log. */
  photoMs: number;
  ocrMs: number;
  /** What went wrong, for the log. Never shown to the person. */
  detail?: string;
}

export interface LabelReadLimits {
  photoMs?: number;
  ocrMs?: number;
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Photographs the frame the camera is holding and reads the printed text on it. It never throws, and it says how
 * it ended instead of returning a bare empty string, so a scan that read a code can tell a label with no text on
 * it from a camera that refused the photo. Each stage has its own limit, so a slow phone costs the label and never
 * the code.
 */
export async function readLabelText(
  takeStill: TakeStill,
  recognize: RecognizeText,
  limits: LabelReadLimits = {}
): Promise<LabelRead> {
  const photoLimit = limits.photoMs ?? PHOTO_LIMIT_MS;
  const ocrLimit = limits.ocrMs ?? OCR_LIMIT_MS;

  const photoStart = Date.now();
  let uri: string | undefined;
  try {
    const shot = await withTimeout(takeStill, 'scan.label.photo', photoLimit);
    uri = shot?.uri;
  } catch (error) {
    return { status: 'photo-failed', text: '', photoMs: Date.now() - photoStart, ocrMs: 0, detail: reasonOf(error) };
  }
  const photoMs = Date.now() - photoStart;
  if (!uri) return { status: 'no-photo', text: '', photoMs, ocrMs: 0 };

  const ocrStart = Date.now();
  try {
    const text = trimLabelText(await withTimeout(() => recognize(uri), 'scan.label.ocr', ocrLimit));
    return { status: text === '' ? 'empty' : 'read', text, photoMs, ocrMs: Date.now() - ocrStart };
  } catch (error) {
    return { status: 'read-failed', text: '', photoMs, ocrMs: Date.now() - ocrStart, detail: reasonOf(error) };
  }
}

/** Said when the build has no text reader at all, as in Expo Go. The barcode is still used. */
export const LABEL_UNAVAILABLE_NOTE = 'Reading label text is not available in this app build, so only the barcode was used.';

const HOLD_CLOSER = 'Hold it flat and closer, in good light, or enter the details yourself.';

/**
 * What to tell the person when a label read did not give the form anything. Undefined when it did: a label with a
 * model, serial or batch number needs no apology. The text is plain advice, since the code was still read.
 */
export function labelScanProblem(read: LabelRead): string | undefined {
  switch (read.status) {
    case 'read':
      return labelHasIdentity(parseLabelText(read.text))
        ? undefined
        : `The label was read, but no model, serial or batch number was found in it. ${HOLD_CLOSER}`;
    case 'empty':
      return `No text could be read from the label. ${HOLD_CLOSER}`;
    case 'no-photo':
    case 'photo-failed':
      return 'The camera could not photograph the label to read its text. The barcode was still used.';
    case 'read-failed':
      return "This phone's text reader could not read the label. The barcode was still used.";
  }
}

/** One line for the console, so a blank form can be traced to the step that lost the label. */
export function describeLabelRead(read: LabelRead): string {
  const parts = [`status=${read.status}`, `photo=${read.photoMs}ms`, `ocr=${read.ocrMs}ms`, `chars=${read.text.length}`];
  if (read.text !== '') {
    const reading = parseLabelText(read.text);
    parts.push(
      `model=${reading.modelNumber ?? '-'}`,
      `serial=${reading.serialNumber ?? '-'}`,
      `batch=${reading.batch ?? '-'}`,
      `name=${reading.name ?? '-'}`
    );
  }
  if (read.detail) parts.push(`detail=${read.detail}`);
  return `[scan] label ${parts.join(' ')}`;
}
