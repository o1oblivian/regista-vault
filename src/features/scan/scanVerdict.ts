import { catalogCode } from '@/lib/identifiers';

import { linearRole, scanRouteKind, type ScanRouteKind } from './scannedCode';

/**
 * What a decoded symbol is, decided before anything is looked up, fetched or saved. A QR code can carry anything:
 * a Wi-Fi password, a sign-in secret, a contact card, or a Regista dossier's verification link. Only a product
 * code, or a label that names a product, should ever reach the item form. Everything here is pure text work, so it
 * costs nothing and can be tested without a camera.
 */

export type RejectReason =
  | 'wifi'
  | 'authenticator'
  | 'contact'
  | 'calendar'
  | 'email'
  | 'phone'
  | 'location'
  | 'payment'
  | 'app'
  | 'malformed';

export type ScanVerdict =
  | { kind: 'product' }
  /** A Regista dossier's QR. `id` and `hash` may be empty: the verify screen then says the code is unreadable. */
  | { kind: 'verify'; id: string; hash: string }
  | { kind: 'reject'; reason: RejectReason; message: string };

/** Each pattern is tested against the start of the trimmed payload, so a label that merely mentions one is unaffected. */
const REJECTS: readonly { reason: RejectReason; pattern: RegExp }[] = [
  { reason: 'wifi', pattern: /^WIFI:/i },
  { reason: 'authenticator', pattern: /^otpauth(?:-migration)?:/i },
  { reason: 'contact', pattern: /^(?:BEGIN:VCARD|MECARD:|BIZCARD:)/i },
  { reason: 'calendar', pattern: /^BEGIN:V(?:EVENT|CALENDAR|TODO)/i },
  { reason: 'email', pattern: /^(?:mailto:|matmsg:|smtp:)/i },
  { reason: 'phone', pattern: /^(?:tel:|sms:|smsto:|mms:|mmsto:)/i },
  { reason: 'location', pattern: /^geo:/i },
  { reason: 'payment', pattern: /^(?:bitcoin|litecoin|ethereum|monero|upi|paypal):/i },
  { reason: 'app', pattern: /^(?:javascript:|vbscript:|data:[a-z]+\/[a-z0-9.+-]+[;,]|file:\/\/|blob:)/i },
];

/** A link for some other app (`fb://`, `intent://`). Web links and Regista's own are judged separately. */
const OTHER_SCHEME = /^([a-z][a-z0-9+.-]*):\/\//i;
const VERIFY_LINK = /^regista:\/\/verify(?=[/?#]|$)/i;

const WHAT: Record<RejectReason, string> = {
  wifi: 'a Wi-Fi network code',
  authenticator: 'a sign-in code for an authenticator app',
  contact: 'a contact card',
  calendar: 'a calendar event',
  email: 'an email address',
  phone: 'a phone number',
  location: 'a map location',
  payment: 'a payment code',
  app: 'a link for another app',
  malformed: 'data Regista cannot read',
};

const ADVICE = "Aim at the product's barcode or its label instead.";

/** The sentence shown when a code is set aside. Plain words, and what to do next. */
export function rejectMessage(reason: RejectReason): string {
  return reason === 'malformed' ? `That QR code holds ${WHAT[reason]}. ${ADVICE}` : `That QR code is ${WHAT[reason]}, not a product. ${ADVICE}`;
}

/** JSON that starts like an item record but does not parse. The camera read part of it, or it was never valid. */
function isBrokenJson(text: string): boolean {
  if (!/^\{|^\[\s*[{"]/.test(text)) return false;
  try {
    JSON.parse(text);
    return false;
  } catch {
    return true;
  }
}

function queryOf(text: string): URLSearchParams {
  const query = text.split('#', 1)[0]?.split('?')[1] ?? '';
  return new URLSearchParams(query);
}

/** The Regista verification link in a scan, or null. */
export function verifyLinkFromScan(scanned: string): { id: string; hash: string } | null {
  const text = scanned.trim();
  if (!VERIFY_LINK.test(text)) return null;
  const query = queryOf(text);
  return { id: query.get('d')?.trim() ?? '', hash: query.get('h')?.trim() ?? '' };
}

/** Sorts a scanned payload into a product, a Regista verification link, or something that must not become an item. */
export function judgeScan(scanned: string): ScanVerdict {
  const text = scanned.replace(/^\uFEFF/, '').trim();
  const verify = verifyLinkFromScan(text);
  if (verify) return { kind: 'verify', ...verify };
  for (const { reason, pattern } of REJECTS) {
    if (pattern.test(text)) return { kind: 'reject', reason, message: rejectMessage(reason) };
  }
  const scheme = OTHER_SCHEME.exec(text)?.[1]?.toLowerCase();
  if (scheme && scheme !== 'http' && scheme !== 'https') {
    return { kind: 'reject', reason: 'app', message: rejectMessage('app') };
  }
  if (isBrokenJson(text)) return { kind: 'reject', reason: 'malformed', message: rejectMessage('malformed') };
  return { kind: 'product' };
}

/** The camera's symbol is a 2D mark, which is judged by what it holds rather than by how it is printed. */
const MATRIX_SYMBOL = /qr|datamatrix|pdf417|aztec/i;

export type ScanDecision =
  /** Hand it on. `code` is the value to use (a UPC-E is expanded to the UPC-A catalogs list). */
  | { action: 'use'; code: string; kind: ScanRouteKind; verify?: boolean }
  /** Keep scanning. `note` says why, when the person should be told; a bare misread is not worth a message. */
  | { action: 'ignore'; note?: string };

/**
 * What the scanner does with one decoded symbol. A payload that is not a product (a Wi-Fi code, a sign-in secret)
 * is set aside with a plain note, and a 1D read too short or too unreliable to be a code is dropped quietly, so the
 * camera goes on looking instead of ending the scan on noise. A 1D value that is not a product number is an
 * `identifier`: a serial printed as bars.
 */
export function decideScan(type: string | undefined, raw: string): ScanDecision {
  const text = raw.trim();
  if (text === '') return { action: 'ignore' };
  const verdict = judgeScan(text);
  if (verdict.kind === 'reject') return { action: 'ignore', note: verdict.message };
  if (verdict.kind === 'verify') return { action: 'use', code: text, kind: 'qr', verify: true };

  const symbol = type ?? '';
  if (symbol !== '' && !MATRIX_SYMBOL.test(symbol)) {
    const role = linearRole(symbol, text);
    if (role === 'misread') return { action: 'ignore' };
    if (role === 'identifier') return { action: 'use', code: text, kind: 'identifier' };
    return { action: 'use', code: catalogCode(text, symbol), kind: scanRouteKind(symbol, text) };
  }
  return { action: 'use', code: text, kind: scanRouteKind(type, text) };
}
