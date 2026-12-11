import { File, FileMode, Paths } from 'expo-file-system';

import { createId } from '@/lib/ids';
import { optionalModule } from '@/lib/optionalModule';
import { withTimeout } from '@/lib/with-timeout';

import type { CapturedImage } from './capture';
import { EXIF_READ_BYTES, exifOrientation } from './exifOrientation';
import { fitWithin, planPolish } from './polish';

type SkiaModule = typeof import('@shopify/react-native-skia');

// The graphics library is native-backed. A build without it simply skips polishing; nothing else changes.
const getSkia = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('@shopify/react-native-skia') as SkiaModule
);

/** The long edge of the small copy a plan is worked out from. Plenty to judge tone and colour. */
const SAMPLE_EDGE = 96;
/** The long edge of a polished photo. Matches the stored photo size, so polishing never enlarges a file. */
const MAX_EDGE = 2048;
const JPEG_QUALITY = 90;
/** Polishing is a finishing touch. It is cut off well before a person would wonder what the app is doing. */
export const POLISH_TIMEOUT_MS = 8000;

/**
 * True when the file's pixels are already the right way up. A phone can store a picture sideways with a tag saying so,
 * and a re-saved copy would lose the tag and lie on its side. Those files are left exactly as they are.
 */
function isUpright(uri: string): boolean {
  const handle = new File(uri).open(FileMode.ReadOnly);
  try {
    return exifOrientation(handle.readBytesSync(EXIF_READ_BYTES)) === 1;
  } finally {
    handle.close();
  }
}

/** Tidies a photo's tones and colour and returns the new file, or null when it needs nothing or cannot be done. */
async function render(uri: string): Promise<string | null> {
  const skia = getSkia();
  if (!skia) return null;
  if (!isUpright(uri)) return null;
  const { Skia, ColorType, AlphaType, ImageFormat } = skia;

  const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!image) return null;
  const width = image.width();
  const height = image.height();
  if (width < 2 || height < 2) return null;

  // Judge the photo from a small copy: cheap, and a few thousand pixels say all there is to say about its tones.
  const sample = fitWithin(width, height, SAMPLE_EDGE);
  const small = Skia.Surface.MakeOffscreen(sample.width, sample.height);
  if (!small) return null;
  const smallCanvas = small.getCanvas();
  smallCanvas.scale(sample.width / width, sample.height / height);
  smallCanvas.drawImage(image, 0, 0);
  small.flush();
  const pixels = small
    .makeImageSnapshot()
    .readPixels(0, 0, { width: sample.width, height: sample.height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
  // 8-bit channels are what the plan is written for. Anything else (a float buffer holds 0 to 1) is not judged.
  if (!(pixels instanceof Uint8Array)) return null;

  const plan = planPolish(pixels);
  if (!plan) return null;

  const target = fitWithin(width, height, MAX_EDGE);
  const surface = Skia.Surface.MakeOffscreen(target.width, target.height);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.scale(target.width / width, target.height / height);
  const paint = Skia.Paint();
  paint.setColorFilter(Skia.ColorFilter.MakeMatrix(plan.matrix));
  canvas.drawImage(image, 0, 0, paint);
  surface.flush();
  const bytes = surface.makeImageSnapshot().encodeToBytes(ImageFormat.JPEG, JPEG_QUALITY);
  if (bytes.length === 0) return null;

  const file = new File(Paths.cache, `polished-${createId('p')}.jpg`);
  if (!file.exists) file.create();
  await file.write(bytes);
  return file.uri;
}

/** `polishPhoto` for a picked or cropped image. The size and shape are kept, so only the file changes. */
export async function polishCaptured(image: CapturedImage): Promise<CapturedImage> {
  const uri = await polishPhoto(image.uri);
  return uri === image.uri ? image : { ...image, uri, mimeType: 'image/jpeg', sizeBytes: undefined };
}

/**
 * The photo, tidied: tones stretched to fill the range, a dark one lifted, a lamp's yellow cast eased. Returns the
 * given photo unchanged when it already looks right, when the graphics library is not in this build, or when anything
 * goes wrong. It never throws and never takes long, so it can sit in the middle of adding a photo without risk.
 */
export async function polishPhoto(uri: string): Promise<string> {
  if (uri.trim() === '') return uri;
  try {
    return (await withTimeout(() => render(uri), 'photo.polish', POLISH_TIMEOUT_MS)) ?? uri;
  } catch (error) {
    console.log('[photo] polish skipped', error instanceof Error ? error.message : String(error));
    return uri;
  }
}
