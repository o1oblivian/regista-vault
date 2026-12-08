export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropPixels {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/** Original keeps the photo's own shape. Free starts there and the corners can move. */
export type CropAspect = 'original' | 'free' | 'square' | '4:3' | '3:4';

export type CropCorner = 'tl' | 'tr' | 'bl' | 'br';

export const CROP_ASPECTS: readonly { id: CropAspect; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'free', label: 'Free' },
  { id: 'square', label: 'Square' },
  { id: '4:3', label: '4:3' },
  { id: '3:4', label: '3:4' },
];

/** Smallest edge the freeform window can shrink to. */
export const MIN_CROP_EDGE = 96;

/** Tallest the Name & photo frame grows before it narrows to keep the whole crop visible. */
export const PREVIEW_MAX_HEIGHT = 480;

/** Step 1 frame. A wide crop uses the full slot. A tall crop shrinks so the top and bottom stay in view. */
export function previewFrame(slotWidth: number, ratio: number, maxHeight = PREVIEW_MAX_HEIGHT): { width: number; height: number } | null {
  if (slotWidth <= 0 || ratio <= 0) return null;
  const width = Math.min(slotWidth, maxHeight * ratio);
  return { width, height: width / ratio };
}

/** How far from a corner a drag still grabs that corner. */
export const CORNER_HIT = 36;

function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

/** The area the crop window may occupy. A few percent of inset, so the frame can fill the screen. */
export function cropBounds(stage: Size): Rect {
  'worklet';
  const insetX = Math.max(12, Math.round(stage.width * 0.04));
  const insetY = Math.max(12, Math.round(stage.height * 0.04));
  return {
    x: insetX,
    y: insetY,
    width: Math.max(1, stage.width - insetX * 2),
    height: Math.max(1, stage.height - insetY * 2),
  };
}

function ratioFor(aspect: CropAspect, image: Size): number {
  'worklet';
  if (aspect === 'square') return 1;
  if (aspect === '4:3') return 4 / 3;
  if (aspect === '3:4') return 3 / 4;
  const width = Math.max(image.width, 1);
  const height = Math.max(image.height, 1);
  return width / height;
}

function fitRatio(bounds: Rect, ratio: number): Rect {
  'worklet';
  let width = bounds.width;
  let height = width / ratio;
  if (height > bounds.height) {
    height = bounds.height;
    width = height * ratio;
  }
  return {
    x: bounds.x + (bounds.width - width) / 2,
    y: bounds.y + (bounds.height - height) / 2,
    width,
    height,
  };
}

/**
 * Largest crop window of the chosen shape that fits in the stage.
 * Free starts as the photo's own shape; the corners then move it.
 */
export function frameForAspect(bounds: Rect, aspect: CropAspect, image: Size): Rect {
  'worklet';
  return fitRatio(bounds, ratioFor(aspect === 'free' ? 'original' : aspect, image));
}

/** Screen pixels per image pixel when the whole photo fits in `bounds` (gesture scale 1). */
export function containBase(image: Size, bounds: Size): number {
  'worklet';
  const width = Math.max(image.width, 1);
  const height = Math.max(image.height, 1);
  return Math.min(bounds.width / width, bounds.height / height);
}

/** Smallest gesture scale at which the photo still covers the crop window. */
export function minCoverScale(image: Size, frame: Size, base: number): number {
  'worklet';
  if (base <= 0 || image.width <= 0 || image.height <= 0) return 1;
  const cover = Math.max(frame.width / image.width, frame.height / image.height);
  return Math.max(cover / base, 1);
}

export function maxZoom(minScale: number): number {
  'worklet';
  return Math.max(5, minScale * 3);
}

function clampAxis(
  translation: number,
  stageSize: number,
  frameStart: number,
  frameSize: number,
  display: number,
): number {
  'worklet';
  const stageCenter = stageSize / 2;
  const frameCenter = frameStart + frameSize / 2;
  if (display <= frameSize + 0.5) return frameCenter - stageCenter;
  const half = display / 2;
  const minCenter = frameStart + frameSize - half;
  const maxCenter = frameStart + half;
  const center = clamp(stageCenter + translation, minCenter, maxCenter);
  return center - stageCenter;
}

/** Keeps the crop window covered by the photo. A photo smaller than the window stays centered in it. */
export function clampPan(
  tx: number,
  ty: number,
  stage: Size,
  frame: Rect,
  image: Size,
  base: number,
  scale: number,
): { tx: number; ty: number } {
  'worklet';
  return {
    tx: clampAxis(tx, stage.width, frame.x, frame.width, image.width * base * scale),
    ty: clampAxis(ty, stage.height, frame.y, frame.height, image.height * base * scale),
  };
}

/** Centers the photo on the crop window, then pulls it back inside the pan limits. */
export function centeredPan(stage: Size, frame: Rect, image: Size, base: number, scale: number): { tx: number; ty: number } {
  'worklet';
  const tx = frame.x + frame.width / 2 - stage.width / 2;
  const ty = frame.y + frame.height / 2 - stage.height / 2;
  return clampPan(tx, ty, stage, frame, image, base, scale);
}

export function pinchTransform(input: {
  startScale: number;
  startTx: number;
  startTy: number;
  factor: number;
  focalX: number;
  focalY: number;
  stage: Size;
  frame: Rect;
  image: Size;
  base: number;
  minScale: number;
  maxScale: number;
}): { scale: number; tx: number; ty: number } {
  'worklet';
  const scale = clamp(input.startScale * input.factor, input.minScale, input.maxScale);
  const ratio = input.startScale === 0 ? 1 : scale / input.startScale;
  const startCx = input.stage.width / 2 + input.startTx;
  const startCy = input.stage.height / 2 + input.startTy;
  const nextCx = input.focalX - (input.focalX - startCx) * ratio;
  const nextCy = input.focalY - (input.focalY - startCy) * ratio;
  const pan = clampPan(
    nextCx - input.stage.width / 2,
    nextCy - input.stage.height / 2,
    input.stage,
    input.frame,
    input.image,
    input.base,
    scale,
  );
  return { scale, tx: pan.tx, ty: pan.ty };
}

export function panTransform(
  startTx: number,
  startTy: number,
  dx: number,
  dy: number,
  stage: Size,
  frame: Rect,
  image: Size,
  base: number,
  scale: number,
): { tx: number; ty: number } {
  'worklet';
  return clampPan(startTx + dx, startTy + dy, stage, frame, image, base, scale);
}

/** Where the photo is drawn. Scale grows around its center; translation is in screen pixels. */
export function imageDisplayRect(stage: Size, image: Size, base: number, scale: number, tx: number, ty: number): Rect {
  'worklet';
  const width = image.width * base * scale;
  const height = image.height * base * scale;
  const cx = stage.width / 2 + tx;
  const cy = stage.height / 2 + ty;
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}

export function intersection(a: Rect, b: Rect): Rect | null {
  'worklet';
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right - x < 1 || bottom - y < 1) return null;
  return { x, y, width: right - x, height: bottom - y };
}

/** Integer crop in the source image. Clamped so the rectangle never leaves the file. */
export function normalizeCrop(raw: CropPixels, image: Size): CropPixels {
  'worklet';
  const imageW = Math.max(1, Math.round(image.width));
  const imageH = Math.max(1, Math.round(image.height));
  let originX = clamp(Math.round(raw.originX), 0, imageW - 1);
  let originY = clamp(Math.round(raw.originY), 0, imageH - 1);
  let width = clamp(Math.round(raw.width), 1, imageW - originX);
  let height = clamp(Math.round(raw.height), 1, imageH - originY);
  if (originX + width > imageW) width = imageW - originX;
  if (originY + height > imageH) height = imageH - originY;
  return { originX, originY, width, height };
}

/**
 * The pixels inside both the crop window and the photo.
 * The on-screen window and this rectangle are the same region: the mask uses the window,
 * and the saved file is this crop of the source.
 */
export function cropPixels(input: {
  stage: Size;
  image: Size;
  frame: Rect;
  base: number;
  scale: number;
  tx: number;
  ty: number;
}): CropPixels {
  'worklet';
  const display = imageDisplayRect(input.stage, input.image, input.base, input.scale, input.tx, input.ty);
  const active = intersection(input.frame, display);
  if (!active || display.width <= 0 || display.height <= 0) {
    return normalizeCrop({ originX: 0, originY: 0, width: input.image.width, height: input.image.height }, input.image);
  }
  const sx = input.image.width / display.width;
  const sy = input.image.height / display.height;
  return normalizeCrop(
    {
      originX: (active.x - display.x) * sx,
      originY: (active.y - display.y) * sy,
      width: active.width * sx,
      height: active.height * sy,
    },
    input.image,
  );
}

export function isWholeImage(crop: CropPixels, image: Size): boolean {
  return (
    crop.originX <= 1 &&
    crop.originY <= 1 &&
    crop.originX + crop.width >= image.width - 1 &&
    crop.originY + crop.height >= image.height - 1
  );
}

export function hitCorner(x: number, y: number, frame: Rect, radius = CORNER_HIT): CropCorner | null {
  'worklet';
  const points: readonly [CropCorner, number, number][] = [
    ['tl', frame.x, frame.y],
    ['tr', frame.x + frame.width, frame.y],
    ['bl', frame.x, frame.y + frame.height],
    ['br', frame.x + frame.width, frame.y + frame.height],
  ];
  for (const [id, px, py] of points) {
    if (Math.abs(x - px) <= radius && Math.abs(y - py) <= radius) return id;
  }
  return null;
}

/** Moves one corner. The opposite corner stays put, and the window stays inside `bounds`. */
export function resizeFrame(start: Rect, corner: CropCorner, point: { x: number; y: number }, bounds: Rect, minSize = MIN_CROP_EDGE): Rect {
  'worklet';
  const minW = Math.min(minSize, bounds.width);
  const minH = Math.min(minSize, bounds.height);
  const anchorX = corner === 'tl' || corner === 'bl' ? start.x + start.width : start.x;
  const anchorY = corner === 'tl' || corner === 'tr' ? start.y + start.height : start.y;
  let x = clamp(point.x, bounds.x, bounds.x + bounds.width);
  let y = clamp(point.y, bounds.y, bounds.y + bounds.height);
  if (corner === 'tl' || corner === 'bl') x = Math.min(x, anchorX - minW);
  else x = Math.max(x, anchorX + minW);
  if (corner === 'tl' || corner === 'tr') y = Math.min(y, anchorY - minH);
  else y = Math.max(y, anchorY + minH);
  x = clamp(x, bounds.x, bounds.x + bounds.width);
  y = clamp(y, bounds.y, bounds.y + bounds.height);

  const left = Math.min(x, anchorX);
  const top = Math.min(y, anchorY);
  const width = Math.max(minW, Math.abs(anchorX - x));
  const height = Math.max(minH, Math.abs(anchorY - y));
  let rect = { x: left, y: top, width, height };
  if (rect.x < bounds.x) rect = { ...rect, x: bounds.x };
  if (rect.y < bounds.y) rect = { ...rect, y: bounds.y };
  if (rect.x + rect.width > bounds.x + bounds.width) rect = { ...rect, width: bounds.x + bounds.width - rect.x };
  if (rect.y + rect.height > bounds.y + bounds.height) rect = { ...rect, height: bounds.y + bounds.height - rect.y };
  return rect;
}

/** After the window moves, zoom in only as far as needed so the photo still covers it. */
export function settleFrame(
  frame: Rect,
  tx: number,
  ty: number,
  scale: number,
  stage: Size,
  image: Size,
  base: number,
): { scale: number; tx: number; ty: number } {
  'worklet';
  const minScale = minCoverScale(image, frame, base);
  const nextScale = clamp(Math.max(scale, minScale), minScale, maxZoom(minScale));
  const pan = clampPan(tx, ty, stage, frame, image, base, nextScale);
  return { scale: nextScale, tx: pan.tx, ty: pan.ty };
}
