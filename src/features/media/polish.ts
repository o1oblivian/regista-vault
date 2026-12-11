/**
 * Decides how to tidy a product photo. Photos of items are taken indoors, under a lamp, on a bed or a bench, and look
 * dull, dim and yellow. The fix is deliberately gentle: stretch the tones so the photo uses its full range, lift one
 * that is dark, and nudge the colours a little toward neutral. A photo that is already good is left alone, so it is
 * never re-encoded for nothing. The plan is worked out from a small sample of the picture; the drawing is done by the
 * graphics library, in `polishImage.ts`.
 */

/** A 4x5 colour matrix, row by row (red, green, blue, alpha), with offsets as fractions of full brightness. */
export type ColorMatrix = number[];

export interface PolishPlan {
  matrix: ColorMatrix;
  /** How much the tones were stretched. 1 is not at all. */
  stretch: number;
  /** How much a dark photo was brightened, out of 255. */
  lift: number;
  /** Per-channel colour correction. 1 is none. */
  gains: [number, number, number];
}

/** The tail of the tones ignored when finding the darkest and lightest points, so one speck does not set them. */
const CLIP = 0.01;
/** A picture whose tones span less than this is a flat colour or a blank frame, not something to stretch. */
const MIN_RANGE = 24;
/** Tones are never stretched beyond this, so a photo is improved, not made harsh. */
const MAX_STRETCH = 1.7;
/** A photo with an average brightness under this is lifted toward it. */
const TARGET_MEAN = 105;
const MAX_LIFT = 30;
/** Colour correction is half of what a perfect grey-world fix would be, and never more than this either way. */
const CAST_SHARE = 0.5;
const CAST_LIMIT = 0.1;
/** Changes smaller than these are not worth re-encoding the photo for. */
const NEGLIGIBLE_STRETCH = 0.04;
const NEGLIGIBLE_LIFT = 4;
const NEGLIGIBLE_CAST = 0.02;
/** The lightest share of the picture read for its colour cast. It is usually paper, a wall or a backdrop. */
const BRIGHT_SHARE = 0.08;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const luma = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;

/** The tone below which this share of the counted pixels fall. */
function percentile(histogram: readonly number[], total: number, share: number): number {
  const target = total * share;
  let seen = 0;
  for (let tone = 0; tone < 256; tone += 1) {
    seen += histogram[tone] ?? 0;
    if (seen >= target) return tone;
  }
  return 255;
}

/**
 * The correction for a photo, from its pixels as red, green, blue, alpha bytes in turn. Returns null when the photo
 * needs none, or is too small or too flat to judge.
 */
export function planPolish(rgba: ArrayLike<number>): PolishPlan | null {
  const histogram = new Array<number>(256).fill(0);
  let total = 0;
  let lumaSum = 0;
  for (let at = 0; at + 3 < rgba.length; at += 4) {
    if ((rgba[at + 3] ?? 255) < 128) continue;
    const tone = Math.round(luma(rgba[at] ?? 0, rgba[at + 1] ?? 0, rgba[at + 2] ?? 0));
    histogram[tone] = (histogram[tone] ?? 0) + 1;
    lumaSum += tone;
    total += 1;
  }
  if (total < 64) return null;

  const darkest = percentile(histogram, total, CLIP);
  const lightest = percentile(histogram, total, 1 - CLIP);
  if (lightest - darkest < MIN_RANGE) return null;

  // The tones are stretched to fill the range, but never by more than MAX_STRETCH. When that limit bites, the range is
  // widened evenly around its middle, so a dull photo gains contrast at both ends instead of only losing its lights.
  let black = darkest;
  let white = lightest;
  if (255 / (white - black) > MAX_STRETCH) {
    const half = 255 / MAX_STRETCH / 2;
    black = Math.max(0, (black + white) / 2 - half);
    white = black + 2 * half;
  }
  const stretch = clamp(255 / (white - black), 1, MAX_STRETCH);
  const stretchedMean = (lumaSum / total - black) * stretch;
  const lift = stretchedMean < TARGET_MEAN ? Math.min(MAX_LIFT, TARGET_MEAN - stretchedMean) : 0;

  // Colour cast: the lightest pixels are usually neutral, so a tint there is the light's, not the object's.
  const brightFrom = percentile(histogram, total, 1 - BRIGHT_SHARE);
  let r = 0;
  let g = 0;
  let b = 0;
  let counted = 0;
  for (let at = 0; at + 3 < rgba.length; at += 4) {
    if ((rgba[at + 3] ?? 255) < 128) continue;
    const red = rgba[at] ?? 0;
    const green = rgba[at + 1] ?? 0;
    const blue = rgba[at + 2] ?? 0;
    if (luma(red, green, blue) < brightFrom) continue;
    r += red;
    g += green;
    b += blue;
    counted += 1;
  }
  const gainFor = (channel: number): number => {
    if (counted === 0 || channel <= 0) return 1;
    const grey = (r + g + b) / 3;
    return clamp(1 + CAST_SHARE * (grey / channel - 1), 1 - CAST_LIMIT, 1 + CAST_LIMIT);
  };
  const gains: [number, number, number] = [gainFor(r), gainFor(g), gainFor(b)];

  const worthIt =
    stretch - 1 >= NEGLIGIBLE_STRETCH || lift >= NEGLIGIBLE_LIFT || gains.some((gain) => Math.abs(gain - 1) >= NEGLIGIBLE_CAST);
  if (!worthIt) return null;

  const offset = (-black * stretch + lift) / 255;
  const [red, green, blue] = gains;
  const matrix: ColorMatrix = [
    stretch * red, 0, 0, 0, offset,
    0, stretch * green, 0, 0, offset,
    0, 0, stretch * blue, 0, offset,
    0, 0, 0, 1, 0,
  ];
  return { matrix, stretch, lift, gains };
}

/** What a plan does to one pixel, red, green, blue as 0 to 255. For checking a plan without a graphics library. */
export function applyPlan(matrix: ColorMatrix, pixel: readonly [number, number, number]): [number, number, number] {
  const [r, g, b] = pixel;
  const channel = (row: number) => {
    const value = ((matrix[row * 5] ?? 0) * r + (matrix[row * 5 + 1] ?? 0) * g + (matrix[row * 5 + 2] ?? 0) * b) + (matrix[row * 5 + 4] ?? 0) * 255;
    return clamp(Math.round(value), 0, 255);
  };
  return [channel(0), channel(1), channel(2)];
}

/** The size to draw a picture at so its long edge is at most `max`, never enlarging it. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > max) || !(width > 0) || !(height > 0)) return { width, height };
  const scale = max / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
