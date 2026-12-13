import type { RecognizeText } from '@/features/capture/extract/extractFromImage';
import { errorMessage } from '@/lib/errorMessage';
import { withTimeout } from '@/lib/withTimeout';

import { labelHasIdentity, parseLabelText } from './label/labelText';
import { trimLabelText } from './label/lines';
import type { CodeLookup } from './scanTypes';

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
  return errorMessage(error);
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

export interface LabelRetryOptions extends LabelReadLimits {
  /** Photos to try in all. */
  attempts?: number;
  /** Pause before the next photo, so the hand and the focus can settle. */
  settleMs?: number;
  /** A new photo is not started once the scan has spent this long already. */
  budgetMs?: number;
  /** Replaced in tests. */
  wait?: (ms: number) => Promise<void>;
}

/** How much a read is worth: a label with something that names the unit, then any text, then nothing. */
function worth(read: LabelRead): number {
  if (read.text === '') return 0;
  return labelHasIdentity(parseLabelText(read.text)) ? 2 : 1;
}

/** Whichever read says more. Of two reads that say the same amount, the longer text. */
function betterRead(first: LabelRead, second: LabelRead): LabelRead {
  const a = worth(first);
  const b = worth(second);
  if (a !== b) return a > b ? first : second;
  return second.text.length > first.text.length ? second : first;
}

/**
 * Reads the label, and tries once more when the first photo gave nothing that names the unit. The photo is taken
 * the instant a barcode is seen, which is also the moment the phone is moving, so a blurred first frame is common.
 * It stops as soon as a read has a model, serial or batch number, never retries a text reader that is itself
 * broken, and starts no new photo once the scan has already waited long.
 */
export async function readLabelWithRetry(
  takeStill: TakeStill,
  recognize: RecognizeText,
  options: LabelRetryOptions = {}
): Promise<LabelRead> {
  const attempts = Math.max(1, options.attempts ?? 2);
  const settleMs = options.settleMs ?? 450;
  const budgetMs = options.budgetMs ?? 3500;
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const started = Date.now();

  let best = await readLabelText(takeStill, recognize, options);
  for (let attempt = 1; attempt < attempts; attempt += 1) {
    if (best.status === 'read-failed' || worth(best) === 2) break;
    if (Date.now() - started > budgetMs) break;
    await wait(settleMs);
    best = betterRead(best, await readLabelText(takeStill, recognize, options));
  }
  return best;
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

export interface ScanFields {
  name?: string;
  brand?: string;
  modelNumber?: string;
  serialNumber?: string;
  /** Set when a barcode or QR code was read, whether or not the label was. */
  barcode?: string;
}

function filled(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

function joinOr(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} or ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

export interface ScanNoticeSource {
  /** Text that actually came back from a label read. Empty when the build never tried, or the read returned nothing. */
  labelText?: string;
  /** False in Expo Go and any build with no on-device text reader. */
  ocrAvailable: boolean;
  /** What the catalogs said about the scanned code, once the lookup has finished. */
  lookup?: CodeLookup;
}

/** The catalog's side of the story, in plain words. Nothing when it found the product, or the label named it anyway. */
function catalogLine(lookup: CodeLookup | undefined, named: boolean): string | undefined {
  if (!lookup) return undefined;
  switch (lookup.status) {
    case 'found':
      return undefined;
    case 'not-found':
      return named ? undefined : `${lookup.code} was read, but no product catalog lists it.`;
    case 'busy':
      return `The product catalog is busy, so ${lookup.code} could not be looked up. Scan it again in a minute.`;
    case 'unreachable':
      return `The product catalog could not be reached, so ${lookup.code} could not be looked up. Check the connection and scan again.`;
  }
}

/**
 * What the form should say after a scan, in the order a person needs it: whether the code was found, whether the
 * label could be read, and what is left for them to fill in. It says nothing when the scan filled the item. A build
 * with no text reader says so instead of claiming the label came back empty, and once a label was read only the fields
 * still empty are named.
 */
export function scanNotice(fields: ScanFields, source: ScanNoticeSource): string | undefined {
  const named = filled(fields.name);
  const lines: string[] = [];
  const catalog = catalogLine(source.lookup, named);
  if (catalog) lines.push(catalog);

  if (!source.labelText?.trim() && !source.ocrAvailable) {
    lines.push(LABEL_UNAVAILABLE_NOTE);
    if (!named) lines.push('Enter the name below.');
  } else {
    const missing = scanFieldWarning(fields);
    if (missing) lines.push(missing);
  }
  return lines.length > 0 ? lines.join(' ') : undefined;
}

/**
 * A warning for the fields a scan left empty. Nothing, when every field was filled. It never claims the label
 * could not be read, or that no model or serial was found, once a name, brand, barcode, model or serial is already
 * in the form. Each missing field is named on its own.
 */
export function scanFieldWarning(fields: ScanFields): string | undefined {
  const missing = [
    filled(fields.name) ? '' : 'name',
    filled(fields.brand) ? '' : 'brand',
    filled(fields.modelNumber) ? '' : 'model number',
    filled(fields.serialNumber) ? '' : 'serial number',
  ].filter((field) => field !== '');
  if (missing.length === 0) return undefined;
  const resolved =
    filled(fields.name) || filled(fields.brand) || filled(fields.modelNumber) || filled(fields.serialNumber) || filled(fields.barcode);
  if (!resolved) {
    return `No text could be read from the label. ${HOLD_CLOSER}`;
  }
  return `No ${joinOr(missing)} was read from the label.`;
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
