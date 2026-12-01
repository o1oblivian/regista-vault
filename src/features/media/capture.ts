import * as ImagePicker from 'expo-image-picker';

import { optionalModule } from '@/lib/optionalModule';

const getImageManipulator = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-image-manipulator') as typeof import('expo-image-manipulator')
);

export type CaptureSource = 'camera' | 'library';

export interface CapturedImage {
  /** Temporary file in the cache directory. Persist it with `persistMedia` before storing. */
  uri: string;
  mimeType?: string;
  fileName?: string;
  sizeBytes?: number;
}

export type CaptureResult =
  | { status: 'ok'; image: CapturedImage }
  | { status: 'canceled' }
  | { status: 'denied'; canAskAgain: boolean }
  | { status: 'error'; message: string };

export interface CaptureOptions {
  /** Offers a crop step. Photos of the item use 4:3; receipts stay uncropped. */
  allowsEditing?: boolean;
  aspect?: [number, number];
  quality?: number;
}

/** Longest edge kept for stored photos. Phone cameras produce 4000px+ files that cost memory in every list. */
export const MAX_IMAGE_EDGE = 2048;

/** Scales an oversized picture down to `MAX_IMAGE_EDGE` as a JPEG. Falls back to the original if that fails. */
async function downscale(asset: ImagePicker.ImagePickerAsset, quality: number): Promise<CapturedImage> {
  const original: CapturedImage = {
    uri: asset.uri,
    mimeType: asset.mimeType,
    fileName: asset.fileName ?? undefined,
    sizeBytes: asset.fileSize,
  };
  if (Math.max(asset.width, asset.height) <= MAX_IMAGE_EDGE) return original;

  // Not every build ships the image manipulator; without it the original is stored as it was.
  const ImageManipulator = getImageManipulator();
  if (!ImageManipulator) return original;

  try {
    const context = ImageManipulator.ImageManipulator.manipulate(asset.uri);
    context.resize(asset.width >= asset.height ? { width: MAX_IMAGE_EDGE } : { height: MAX_IMAGE_EDGE });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: quality });
    return { uri: saved.uri, mimeType: 'image/jpeg', fileName: original.fileName };
  } catch (error) {
    console.log('Could not downscale the picture, keeping the original', error);
    return original;
  }
}

/**
 * Opens the camera or photo library and resolves with a plain result.
 *
 * These calls wait on the user, so they are deliberately not wrapped in the
 * 15s `withTimeout`: a person framing a receipt would be cut off mid-shot.
 */
export async function captureImage(
  source: CaptureSource,
  { allowsEditing = false, aspect, quality = 0.9 }: CaptureOptions = {}
): Promise<CaptureResult> {
  try {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { status: 'denied', canAskAgain: permission.canAskAgain };
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing,
      aspect,
      quality,
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return { status: 'canceled' };

    return { status: 'ok', image: await downscale(asset, quality) };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}
