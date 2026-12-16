/**
 * Full-size photos taken while scanning: which code kinds are read, how the label is cut out, and which code on a photo wins.
 */

import { scanFromURLAsync, type BarcodeType } from 'expo-camera';

import { cropCapturedImage } from '@/features/media/capture';
import { errorMessage } from '@/lib/errorMessage';
import { withTimeout } from '@/lib/withTimeout';

import { isProductNumber, type ScanRouteKind } from './scannedCode';
import { viewfinderCrop } from './viewfinderCrop';

const LINEAR_TYPES: BarcodeType[] = ['codabar', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'itf14', 'upc_a', 'upc_e'];
const QR_TYPES: BarcodeType[] = ['qr'];

/** Dense 2D marks on serial plates and shipping labels. Read where the scan also reads the label. */
const PLATE_TYPES: BarcodeType[] = ['aztec', 'datamatrix', 'pdf417'];

/** Text on a label is small and fine. A heavily compressed still smears it, so this stays well above a thumbnail. */
export const LABEL_STILL = { quality: 0.7, shutterSound: false } as const;

/** The code kinds a still is read for. Matches the live preview. */
export const stillTypes = (withLabel: boolean): BarcodeType[] =>
  withLabel ? [...LINEAR_TYPES, ...QR_TYPES, ...PLATE_TYPES] : [...LINEAR_TYPES, ...QR_TYPES];

/** True for a QR code whose content is a plain web address with no product number in it. */
export function isWebLinkQr(type: string, code: string): boolean {
  return String(type).toLowerCase().includes('qr') && /^https?:\/\//i.test(code) && !isProductNumber(code);
}

/**
 * The scan window cut out of a still, for the text reader. The barcode reader keeps the whole photo: a code
 * can sit on the edge of the window. A crop that cannot be made returns the original.
 */
export async function cropLabelStill(
  shot: { uri: string; width: number; height: number },
  screen: { width: number; height: number },
  frame: number
): Promise<string> {
  const crop = viewfinderCrop(shot, screen, frame);
  if (!crop) return shot.uri;
  try {
    const saved = await cropCapturedImage({ uri: shot.uri, width: shot.width, height: shot.height }, crop, LABEL_STILL.quality);
    return saved.uri;
  } catch (error) {
    console.warn('[scan] label crop failed', errorMessage(error));
    return shot.uri;
  }
}

/** The codes in one full-size photo, or none. The reader can fail or refuse; that is never an error for the scan. */
export async function readCodesFromStill(uri: string, withLabel: boolean): Promise<{ data: string; type: string }[]> {
  try {
    const found = await withTimeout(() => scanFromURLAsync(uri, stillTypes(withLabel)), 'scan.still.codes', 4000);
    return found
      .map((item) => ({ data: item.data.trim(), type: String(item.type) }))
      .filter((item) => item.data !== '');
  } catch (error) {
    console.warn('[scan] still code read failed', errorMessage(error));
    return [];
  }
}

/** A code read from a still that the scan can use: what it is worth, and the text as the camera reported it. */
export interface StillCode {
  data: string;
  raw: string;
  kind: ScanRouteKind;
}

/** A 1D product barcode on the same photo wins over a QR code, the same way the live preview prefers the bars. */
export function pickStillCode(codes: readonly StillCode[]): StillCode | undefined {
  return (
    codes.find((item) => item.kind === 'linear' && isProductNumber(item.data)) ??
    codes.find((item) => isProductNumber(item.data)) ??
    codes.find((item) => item.kind === 'qr') ??
    codes[0]
  );
}

/** A web address on the same photo as the barcode. Used only when that barcode does not already finish the item. */
export function companionUrl(codes: readonly { data: string }[], chosen: string): string | undefined {
  return codes.map((item) => item.data.trim()).find((data) => data !== chosen && /^https?:\/\//i.test(data));
}
