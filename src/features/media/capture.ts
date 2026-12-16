import * as ImagePicker from 'expo-image-picker';

import { errorMessage } from '@/lib/errorMessage';
import { ensureCachedFile } from '@/lib/mediaStorage';
import { optionalModule } from '@/lib/optionalModule';

import { isWholeImage, type CropPixels } from './cropFrame';

const getImageManipulator = optionalModule(
  () => require('expo-image-manipulator') as typeof import('expo-image-manipulator')
);

export type CaptureSource = 'camera' | 'library';

export interface CapturedImage {
  /** Temporary file in the cache directory. Persist it with `persistMedia` before storing. */
  uri: string;
  mimeType?: string;
  fileName?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
}

export type CaptureResult =
  | { status: 'ok'; image: CapturedImage }
  | { status: 'canceled' }
  | { status: 'denied'; canAskAgain: boolean }
  | { status: 'error'; message: string };

export interface CaptureOptions {
  /**
   * The system crop sheet. Item photos from the library skip this and use the in-app cropper;
   * the system sheet locks tall photos into a short strip.
   */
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
    width: asset.width,
    height: asset.height,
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
    return { uri: saved.uri, mimeType: 'image/jpeg', fileName: original.fileName, width: saved.width, height: saved.height };
  } catch (error) {
    console.warn('Could not downscale the picture, keeping the original', error);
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

    const uri = asset.uri.startsWith('content:') ? await ensureCachedFile(asset.uri, asset.mimeType) : asset.uri;
    return { status: 'ok', image: await downscale({ ...asset, uri }, quality) };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

/**
 * Cuts `crop` out of an image that is already at most `MAX_IMAGE_EDGE` on its long side.
 * A crop of the whole frame returns the file unchanged so it is not compressed twice.
 */
export async function cropCapturedImage(
  source: CapturedImage,
  crop: CropPixels,
  quality = 0.9,
): Promise<CapturedImage> {
  const width = source.width ?? 0;
  const height = source.height ?? 0;
  if (width < 2 || height < 2 || isWholeImage(crop, { width, height })) return source;

  const ImageManipulator = getImageManipulator();
  if (!ImageManipulator) return source;

  try {
    const context = ImageManipulator.ImageManipulator.manipulate(source.uri);
    context.crop(crop);
    const longest = Math.max(crop.width, crop.height);
    if (longest > MAX_IMAGE_EDGE) {
      context.resize(crop.width >= crop.height ? { width: MAX_IMAGE_EDGE } : { height: MAX_IMAGE_EDGE });
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: quality });
    return { uri: saved.uri, mimeType: 'image/jpeg', fileName: source.fileName, width: saved.width, height: saved.height };
  } catch (error) {
    console.warn('Could not crop the picture, keeping the original', error);
    return source;
  }
}
