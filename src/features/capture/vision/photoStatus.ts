/** Short lines shown on a photo. Two at most, so the picture stays readable. */
export const PHOTO_BADGE_LIMIT = 2;

export interface PhotoStatusInput {
  reading: boolean;
  categorySuggested: boolean;
  nameSuggested: boolean;
  /** A brand, model or serial the reader found. Already shortened. */
  ocr: string | null;
}

interface ReadableLabel {
  brand?: string;
  modelNumber?: string;
  serialNumber?: string;
}

function clip(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 32 ? `${clean.slice(0, 29)}…` : clean;
}

/** One line for a label the camera read, or null when nothing useful was found. */
export function ocrHint(fields: ReadableLabel | null | undefined): string | null {
  if (!fields) return null;
  const title = [fields.brand, fields.modelNumber].filter((part) => part && part.trim() !== '').join(' ');
  if (title) return clip(`Read ${title}`);
  if (fields.serialNumber && fields.serialNumber.trim() !== '') return 'Serial read';
  return null;
}

/**
 * The badges for the photo frame, most useful first. A running read stays visible; a suggested name waits
 * until that read has finished so the frame does not say both at once.
 */
export function photoStatusBadges(input: PhotoStatusInput): string[] {
  const badges: string[] = [];
  if (input.reading) badges.push('Checking photo');
  if (input.ocr) badges.push(input.ocr);
  if (input.categorySuggested) badges.push('Category suggested');
  if (input.nameSuggested && !input.reading) badges.push('Name suggested');
  return badges.slice(0, PHOTO_BADGE_LIMIT);
}
