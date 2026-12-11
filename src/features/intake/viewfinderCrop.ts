import type { CropPixels } from '@/features/media/cropFrame';

/**
 * The scan window, in the photo's own pixels.
 * The camera preview fills the screen, and the square window sits in the middle of it. Text outside that
 * window (a shelf, a page, another pack) is not part of the label, so the reader is given only this crop.
 * Returns null when the sizes cannot be mapped, and the caller then reads the whole photo.
 */
export function viewfinderCrop(
  photo: { width: number; height: number },
  screen: { width: number; height: number },
  frame: number,
): CropPixels | null {
  const photoW = photo.width;
  const photoH = photo.height;
  const screenW = screen.width;
  const screenH = screen.height;
  if (!(photoW > 1) || !(photoH > 1) || !(screenW > 1) || !(screenH > 1) || !(frame > 1)) return null;

  const scale = Math.max(screenW / photoW, screenH / photoH);
  if (!(scale > 0)) return null;
  const offsetX = (photoW * scale - screenW) / 2;
  const offsetY = (photoH * scale - screenH) / 2;
  const windowX = (screenW - frame) / 2;
  const windowY = (screenH - frame) / 2;

  let originX = Math.round((offsetX + windowX) / scale);
  let originY = Math.round((offsetY + windowY) / scale);
  let size = Math.round(frame / scale);
  originX = Math.max(0, Math.min(originX, photoW - 1));
  originY = Math.max(0, Math.min(originY, photoH - 1));
  size = Math.max(1, Math.min(size, photoW - originX, photoH - originY));
  if (size < 32) return null;
  return { originX, originY, width: size, height: size };
}
