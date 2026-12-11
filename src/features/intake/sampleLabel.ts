import { deviceRecognizer } from '@/features/capture/extract/extractFromImage';

/**
 * A shoe-box label as the on-device reader returns it. Expo Go has no text reader, so this is fed through the
 * same parser and Add item path a photograph would take. The purchase order is the batch; the form keeps it in
 * Serial number when the label has no separate serial.
 */
export const SAMPLE_SHOE_LABEL = [
  'PROGRID OMNI 9',
  'S101835-1003',
  '9.5 USA 11 USA',
  'Saucony',
  'Originals',
  'TORTE/BLACK TORTE/NOIR',
  'PO84700637748',
].join('\n');

/** The barcode printed with that label. */
export const SAMPLE_SHOE_CODE = '195019541177';

/** True when this build can read printed text. Expo Go and the web cannot. */
export function labelOcrAvailable(): boolean {
  return deviceRecognizer() !== null;
}

/**
 * The sample control is for a dev bundle, Expo Go, and any build whose text reader is missing. A release build
 * that can read labels does not show it.
 */
export function showSampleLabel(): boolean {
  return __DEV__ || !labelOcrAvailable();
}
