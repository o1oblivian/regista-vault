export type DocumentPreviewKind = 'image' | 'pdf' | 'missing' | 'other';

const IMAGE_EXT = /\.(jpe?g|png|gif|heic|heif|webp)(?:$|\?)/i;
const PDF_EXT = /\.pdf(?:$|\?)/i;
const EXTENSION = /\.[a-z0-9]{2,5}(?:$|\?)/i;

/**
 * What the document viewer can draw. Mime type wins when it is specific. A missing or generic type
 * falls back to the file name, and a photo saved without an extension (the `.bin` copies) is still tried as an image.
 */
export function previewKind(uri: string | undefined | null, mimeType?: string | null): DocumentPreviewKind {
  const value = uri?.trim() ?? '';
  if (value === '') return 'missing';

  const mime = mimeType?.trim().toLowerCase() ?? '';
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf' || mime === 'application/x-pdf') return 'pdf';
  if (IMAGE_EXT.test(value)) return 'image';
  if (PDF_EXT.test(value)) return 'pdf';
  if ((mime === '' || mime === 'application/octet-stream') && (!EXTENSION.test(value) || /\.bin(?:$|\?)/i.test(value))) {
    return 'image';
  }
  return 'other';
}
