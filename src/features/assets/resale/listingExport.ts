export function imageExtension(uri: string): string {
  const match = /\.(jpe?g|png|webp|heic|heif)(?:\?|#|$)/i.exec(uri);
  const ext = match?.[1]?.toLowerCase() ?? 'jpg';
  return ext === 'jpeg' ? 'jpg' : ext;
}

export function imageMime(uri: string): string {
  const ext = imageExtension(uri);
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  return 'image/jpeg';
}

/** Short line after Share. Never includes a native error. */
export function shareStatus(copied: boolean): string {
  return copied ? 'Copied listing text. Share sheet ready.' : 'Share sheet ready.';
}

/** Short line after Open. Never includes a native error. */
export function openStatus(copied: boolean): string {
  return copied ? 'Copied listing text.' : 'The listing was not copied.';
}
