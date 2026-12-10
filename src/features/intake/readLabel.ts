import type { RecognizeText } from '@/features/capture/extract/extractFromImage';
import { trimLabelText } from '@/features/catalog/online/labelText';
import { withTimeout } from '@/lib/with-timeout';

/** How long a scan waits for the label text after a code is read. The code is already in hand, so it is short. */
export const LABEL_READ_MS = 5000;

/** Takes one photo of what the camera sees. */
export type TakeStill = () => Promise<{ uri?: string } | null | undefined>;

/**
 * Photographs the frame the camera is holding and reads the printed text on it. It never throws and never waits
 * longer than `timeoutMs` for the photo and the reading together, so a scan that has already read a code loses
 * nothing but the label when the phone is slow or cannot read text. Resolves with an empty string for no text.
 */
export async function readLabelText(
  takeStill: TakeStill,
  recognize: RecognizeText,
  timeoutMs: number = LABEL_READ_MS
): Promise<string> {
  try {
    return await withTimeout(
      async () => {
        const shot = await takeStill();
        if (!shot?.uri) return '';
        return trimLabelText(await recognize(shot.uri));
      },
      'scan.readLabel',
      timeoutMs
    );
  } catch {
    return '';
  }
}
