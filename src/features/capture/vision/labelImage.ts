import { optionalModule } from '@/lib/optionalModule';
import { withTimeout } from '@/lib/with-timeout';

/** Ignore a label the model is not reasonably sure about. */
const MIN_CONFIDENCE = 0.6;
const LABEL_TIMEOUT_MS = 8_000;

export interface ImageLabel {
  text: string;
  confidence: number;
}

export type LabelImage = (uri: string) => Promise<ImageLabel[]>;

type LabelModule = typeof import('@react-native-ml-kit/image-labeling');

const getModule = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('@react-native-ml-kit/image-labeling') as LabelModule
);

/**
 * The phone's image labeller, or null in Expo Go, on the web, and in a build made before the module was added.
 * The package's stand-in throws as soon as it is touched when the native part is missing, so that touch is caught.
 */
export function deviceLabeler(): LabelImage | null {
  const labeling = getModule()?.default;
  if (!labeling) return null;
  try {
    if (typeof labeling.label !== 'function') return null;
  } catch {
    return null;
  }
  return (uri) => labeling.label(uri);
}

/**
 * Labels for one photo, highest confidence first. Never throws: a missing labeller, a timeout or a bad file comes
 * back as an empty list so the form stays usable.
 */
export async function labelImage(uri: string, label: LabelImage | null = deviceLabeler()): Promise<string[]> {
  if (uri.trim() === '' || !label) return [];
  try {
    const labels = await withTimeout(() => label(uri), 'image-label', LABEL_TIMEOUT_MS);
    return labels
      .filter((entry) => entry.confidence >= MIN_CONFIDENCE && entry.text.trim() !== '')
      .sort((a, b) => b.confidence - a.confidence)
      .map((entry) => entry.text.trim());
  } catch {
    return [];
  }
}
