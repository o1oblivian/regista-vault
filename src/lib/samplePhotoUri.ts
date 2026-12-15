/**
 * The sample items carry studio photographs that ship inside the app. They are stored as a short address that names
 * the picture (`sample-photo:drill-2`) instead of a file on the phone, so loading a sample copies nothing, and
 * removing one has no file to clean up. Pure strings, so the domain and its tests can use it; the pictures
 * themselves are in `samplePhotoSource`.
 */
const PREFIX = 'sample-photo:';

/** The address of the `position`th (1 is the cover) bundled photo of the sample `slug`. */
export function samplePhotoUri(slug: string, position: number): string {
  return `${PREFIX}${slug}-${position}`;
}

/** The name of the bundled picture an address stands for, or null for anything else (a file, a web address, blank). */
export function samplePhotoKey(uri: string | undefined): string | null {
  const value = uri?.trim() ?? '';
  return value.startsWith(PREFIX) ? value.slice(PREFIX.length) : null;
}
