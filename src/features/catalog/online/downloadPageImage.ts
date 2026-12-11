import { File, Paths } from 'expo-file-system';

import type { CapturedImage } from '@/features/media/capture';
import { createId } from '@/lib/ids';

import { imageKind, type ImageKind } from './imageKind';
import { absoluteImageUrl, isDownloadableImageUrl } from './pageImage';

/** A picture smaller than this is a tracking dot or an error body, never a product photo. */
const MIN_BYTES = 2_000;
const MIME: Readonly<Record<ImageKind, string>> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Pretends to be a phone browser looking at the page, because some picture servers refuse anything else. */
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  // No AVIF or HEIC: servers that follow this header send a format every phone here can crop.
  Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.5',
};

const DOWNLOAD_TIMEOUT_MS = 12_000;
const EXIF_AND_MAGIC_BYTES = 16;
const BLOCKED = 'This site blocked that photo, so it cannot be cropped. Pick another picture on the page, or continue to the item.';

/**
 * Saves a picture from a web page into the cache and checks that it is really a picture.
 * The address is resolved against the page first. Redirects are followed, and the request carries the page as its
 * referrer so a shop CDN will still hand over the file. Throws an Error whose message is fit to show to the person.
 */
export async function downloadPageImage(url: string, pageUrl: string): Promise<CapturedImage> {
  const absolute = absoluteImageUrl(url, pageUrl);
  if (!absolute || !isDownloadableImageUrl(absolute)) {
    throw new Error('That is not a product photo this phone can download. Tap the main picture on the page.');
  }
  const destination = new File(Paths.cache, `online-${createId('o')}.img`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  let saved: File;
  try {
    saved = await File.downloadFileAsync(absolute, destination, {
      headers: { ...HEADERS, Referer: pageUrl || absolute },
      idempotent: true,
      signal: controller.signal,
    });
  } catch {
    throw new Error(BLOCKED);
  } finally {
    clearTimeout(timer);
  }

  const handle = saved.open();
  let head: Uint8Array;
  try {
    head = handle.readBytesSync(EXIF_AND_MAGIC_BYTES);
  } finally {
    handle.close();
  }
  const kind = imageKind(head);
  if (!kind || saved.size < MIN_BYTES) {
    try {
      saved.delete();
    } catch {
      // The cache is cleared by the system; a leftover file does no harm.
    }
    throw new Error(BLOCKED);
  }

  // The downloaded name carries no extension; give it the right one so the cropper and the stored copy know what it is.
  const fileName = `online-${createId('o')}.${kind}`;
  const named = new File(Paths.cache, fileName);
  await saved.move(named);
  return { uri: named.uri, mimeType: MIME[kind], fileName };
}
