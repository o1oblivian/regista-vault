/** Pure helpers for the dossier. No native modules, so they run under plain Node in tests. */

/** Opens Regista on its verification screen. The production URL scheme, not the Expo Go one. */
const VERIFY_URL_BASE = 'regista://verify';

export function buildVerifyUrl(dossierId: string, verificationHash: string): string {
  return `${VERIFY_URL_BASE}?d=${encodeURIComponent(dossierId)}&h=${encodeURIComponent(verificationHash)}`;
}

export function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** Splits a hash into space-separated groups so it wraps and reads cleanly on paper. */
export function groupHash(hash: string, groupSize: number): string {
  return hash.match(new RegExp(`.{1,${groupSize}}`, 'g'))?.join(' ') ?? hash;
}

/** `YYYY-MM-DD` (UTC) for an epoch-millisecond timestamp. */
export function isoFromTimestamp(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

const IMAGE_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  gif: 'image/gif',
};

/** MIME type for a data URI, from the file extension. Photos default to JPEG. */
export function imageMimeType(uri: string): string {
  const extension = /\.([a-z0-9]{2,5})(?:\?.*)?$/i.exec(uri)?.[1]?.toLowerCase() ?? '';
  return IMAGE_MIME_BY_EXTENSION[extension] ?? 'image/jpeg';
}
