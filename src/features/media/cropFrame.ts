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

/** Original keeps the photo's own shape. The others lock the window to a fixed ratio. */
export type CropAspect = 'original' | 'square' | '4:3' | '3:4';

export const CROP_ASPECTS: readonly { id: CropAspect; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'square', label: 'Square' },
  { id: '4:3', label: '4:3' },
  { id: '3:4', label: '3:4' },
];

/** Tallest the Name & photo frame grows before it narrows to keep the whole crop visible. */
export const PREVIEW_MAX_HEIGHT = 480;

/** A number Android layout and gesture math can use. NaN and non-numbers become `fallback`. */
export function layoutNumber(value: number, fallback: number): number {
  'worklet';
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Step 1 frame. A wide crop uses the full slot. A tall crop shrinks so the top and bottom stay in view. */
export function previewFrame(slotWidth: number, ratio: number, maxHeight = PREVIEW_MAX_HEIGHT): { width: number; height: number } | null {
  if (!(slotWidth > 0) || !(ratio > 0)) return null;
  const width = Math.min(slotWidth, maxHeight * ratio);
  return { width, height: width / ratio };
}

function clamp(value: number, min: number, max: number): number {
  'worklet';
  const low = Number.isFinite(min) ? min : 0;
  const high = Number.isFinite(max) ? max : low;
  const floor = low < high ? low : high;
  const ceiling = low < high ? high : low;
  const next = Number.isFinite(value) ? value : floor;
  return Math.min(ceiling, Math.max(floor, next));
}

/** The area the crop window may occupy. A few percent of inset, so the frame can fill the screen. */
export function cropBounds(stage: Size): Rect {
  'worklet';
  const stageW = layoutNumber(stage.width, 0);
  const stageH = layoutNumber(stage.height, 0);
  const insetX = Math.max(12, Math.round(stageW * 0.04));
  const insetY = Math.max(12, Math.round(stageH * 0.04));
  return {
    x: insetX,
    y: insetY,
    width: Math.max(1, stageW - insetX * 2),
    height: Math.max(1, stageH - insetY * 2),
  };
}

function positive(value: number, fallback = 1): number {
  'worklet';
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function ratioFor(aspect: CropAspect, image: Size): number {
  'worklet';
  if (aspect === 'square') return 1;
  if (aspect === '4:3') return 4 / 3;
  if (aspect === '3:4') return 3 / 4;
  return positive(image.width) / positive(image.height);
}

function fitRatio(bounds: Rect, ratio: number): Rect {
  'worklet';
  const safeRatio = positive(ratio);
  const boundsW = positive(bounds.width);
  const boundsH = positive(bounds.height);
  let width = boundsW;
  let height = width / safeRatio;
  if (height > boundsH) {
    height = boundsH;
    width = height * safeRatio;
  }
  return {
    x: layoutNumber(bounds.x, 0) + (boundsW - width) / 2,
    y: layoutNumber(bounds.y, 0) + (boundsH - height) / 2,
    width,
    height,
  };
}

/** Largest crop window of the chosen shape that fits in the stage. */
export function frameForAspect(bounds: Rect, aspect: CropAspect, image: Size): Rect {
  'worklet';
  return fitRatio(bounds, ratioFor(aspect, image));
}

/** Screen pixels per image pixel when the whole photo fits in `bounds` (gesture scale 1). */
export function containBase(image: Size, bounds: Size): number {
  'worklet';
  const width = positive(image.width);
  const height = positive(image.height);
  const fitted = Math.min(positive(bounds.width) / width, positive(bounds.height) / height);
  return Number.isFinite(fitted) && fitted > 0 ? fitted : 1;
}

/** Smallest gesture scale at which the photo still covers the crop window. */
export function minCoverScale(image: Size, frame: Size, base: number): number {
  'worklet';
  if (!(base > 0) || !(image.width > 0) || !(image.height > 0) || !(frame.width > 0) || !(frame.height > 0)) return 1;
  const cover = Math.max(frame.width / image.width, frame.height / image.height);
  const scale = cover / base;
  return Number.isFinite(scale) ? Math.max(scale, 1) : 1;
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
  const factor = Number.isFinite(input.factor) && input.factor > 0 ? input.factor : 1;
  const scale = clamp(input.startScale * factor, input.minScale, input.maxScale);
  const ratio = !(input.startScale > 0) || !Number.isFinite(scale) ? 1 : scale / input.startScale;
  const stageW = positive(input.stage.width);
  const stageH = positive(input.stage.height);
  const focalX = layoutNumber(input.focalX, stageW / 2);
  const focalY = layoutNumber(input.focalY, stageH / 2);
  const startCx = stageW / 2 + layoutNumber(input.startTx, 0);
  const startCy = stageH / 2 + layoutNumber(input.startTy, 0);
  const nextCx = focalX - (focalX - startCx) * ratio;
  const nextCy = focalY - (focalY - startCy) * ratio;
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
  const width = positive(image.width, 0) * positive(base, 0) * positive(scale, 0);
  const height = positive(image.height, 0) * positive(base, 0) * positive(scale, 0);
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
  if (!active || !(display.width > 0) || !(display.height > 0)) {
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

