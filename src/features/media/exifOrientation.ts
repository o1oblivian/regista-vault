/** The turn a JPEG's EXIF tag asks a viewer to apply: 1 is upright, 3 upside down, 6 and 8 a quarter turn, 2/4/5/7 mirrored. */
export type ExifOrientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const UPRIGHT = 1;
const ORIENTATION_TAG = 0x0112;
const SHORT = 3;

/** Enough of a file to hold its EXIF block, which always comes first. */
export const EXIF_READ_BYTES = 65_536;

function readTiffOrientation(bytes: Uint8Array, tiff: number, end: number): ExifOrientation {
  if (tiff + 8 > end) return UPRIGHT;
  const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
  const big = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d;
  if (!little && !big) return UPRIGHT;

  const u16 = (at: number) => (little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1]);
  const u32 = (at: number) =>
    little
      ? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0
      : ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;

  if (u16(tiff + 2) !== 42) return UPRIGHT;
  const directory = tiff + u32(tiff + 4);
  if (directory + 2 > end) return UPRIGHT;
  const count = u16(directory);
  for (let index = 0; index < count; index += 1) {
    const entry = directory + 2 + index * 12;
    if (entry + 12 > end) return UPRIGHT;
    if (u16(entry) !== ORIENTATION_TAG) continue;
    if (u16(entry + 2) !== SHORT) return UPRIGHT;
    const value = u16(entry + 8);
    return value >= 1 && value <= 8 ? (value as ExifOrientation) : UPRIGHT;
  }
  return UPRIGHT;
}

/**
 * Which way up a JPEG is meant to be shown, read from the start of the file. Phone cameras often store the picture
 * sideways and add this tag instead of turning the pixels, so anything that re-saves the picture has to know it.
 * A file with no tag, no EXIF block or not a JPEG at all is upright. Never throws on a damaged file.
 */
export function exifOrientation(bytes: Uint8Array): ExifOrientation {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return UPRIGHT;

  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return UPRIGHT;
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // Start of scan or end of image: the picture itself begins, so there is no EXIF after this point.
    if (marker === 0xda || marker === 0xd9) return UPRIGHT;
    // Markers that stand alone, without a length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    const length = (bytes[at + 2] << 8) | bytes[at + 3];
    if (length < 2) return UPRIGHT;
    const start = at + 4;
    const end = Math.min(at + 2 + length, bytes.length);
    const isExif =
      marker === 0xe1 &&
      bytes[start] === 0x45 && // E
      bytes[start + 1] === 0x78 && // x
      bytes[start + 2] === 0x69 && // i
      bytes[start + 3] === 0x66 && // f
      bytes[start + 4] === 0 &&
      bytes[start + 5] === 0;
    if (isExif) return readTiffOrientation(bytes, start + 6, end);
    at += 2 + length;
  }
  return UPRIGHT;
}
