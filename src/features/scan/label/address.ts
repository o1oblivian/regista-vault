/**
 * Street addresses and distributor lines printed on a label. They look like names, so the name finder needs to recognise and cut them off.
 */

import { edgeTrim } from './lines';

/**
 * A street, a state, a city, a unit or an importer line. These sit under the product name on Australian labels
 * (`45 Clarence St, Sydney NSW 2000`) and must never be chosen as that name.
 */
const STREET = /\b(?:st|street|rd|road|ave|avenue|blvd|boulevard|ln|lane|cres|crescent|tce|terrace|pde|parade|hwy|highway|court|place)\b/i;

const STATE = /\b(?:nsw|vic|qld|sa|wa|tas|act|nt)\b/i;
const CITY = /\b(?:sydney|melbourne|brisbane|perth|adelaide|hobart|canberra|darwin)\b/i;
const PREMISES = /\b(?:level|suite|unit|floor)\s*(?:\d+\b|[,])|\bpo\s*box\b/i;
const DISTRIBUTOR = /\b(?:distributed\s+by|distributor|importer|imported\s+by|pty\.?\s*ltd|a\.?b\.?n)\b/i;

function bareWord(word: string): string {
  return edgeTrim(word);
}

function isStreetWord(word: string): boolean {
  return STREET.test(bareWord(word));
}

function isAddressWord(word: string): boolean {
  const bare = bareWord(word);
  if (bare === '') return false;
  return STREET.test(bare) || STATE.test(bare) || CITY.test(bare) || PREMISES.test(bare) || DISTRIBUTOR.test(bare) || /^\d{4}$/.test(bare);
}

function isStreetNumber(word: string): boolean {
  return /^\d{1,5}[A-Za-z]?$/.test(bareWord(word));
}

/** True when a line is a street address, a postcode or an importer line rather than a product name. */
export function looksLikeStreetAddress(text: string): boolean {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line === '') return false;
  if (DISTRIBUTOR.test(line) || PREMISES.test(line)) return true;
  const street = STREET.test(line);
  const state = STATE.test(line);
  const city = CITY.test(line);
  const postcode = /\b\d{4}\b/.test(line);
  // "45 Clarence St", including when the product name sits in front of it. "9 Road" in a shoe title is not one.
  const numberedStreet = /\b\d{1,5}\s+[A-Za-z][A-Za-z'.-]*\s+(?:st|street|rd|road|ave|avenue|blvd|boulevard|ln|lane|cres|crescent|tce|terrace|pde|parade|hwy|highway|court|place)\b/i.test(line);
  if (street && (numberedStreet || state || city || postcode)) return true;
  if (state && (city || postcode || street)) return true;
  if (city && (state || postcode || street)) return true;
  const words = line.split(' ');
  return street && words.length <= 4 && /\b(?:st|street|rd|road|ave|avenue|blvd|boulevard|ln|lane|cres|crescent|tce|terrace|pde|parade|hwy|highway|court|place)\b\.?$/i.test(line);
}

/**
 * Where the address begins, so a product name printed on the same line (`Ninja BlendBoss 45 Clarence St`) can be kept.
 * Zero means the whole line is the address.
 */
function addressStart(words: readonly string[]): number {
  const marker = words.findIndex((word) => isAddressWord(word));
  if (marker < 0) return 0;
  for (let index = marker; index >= 1; index -= 1) {
    if (!isStreetNumber(words[index - 1])) continue;
    const between = words.slice(index, marker);
    const streetName = between.length <= 3 && between.every((word) => /[A-Za-z]/.test(word) && !isAddressWord(word));
    if (streetName) return index - 1;
  }
  if (isStreetWord(words[marker]) && marker > 0 && /[A-Za-z]/.test(words[marker - 1]) && !isAddressWord(words[marker - 1])) {
    return marker - 1;
  }
  return marker;
}

/** Drops a street, postcode or distributor from a line. An address on its own becomes empty. */
export function stripAddress(text: string): string {
  if (!looksLikeStreetAddress(text)) return text;
  const words = text.split(' ').filter((word) => word !== '');
  const cut = addressStart(words);
  if (cut <= 0) return '';
  const kept = words.slice(0, cut).join(' ').replace(/[,\s]+$/, '').trim();
  if (kept === '' || looksLikeStreetAddress(kept)) return '';
  return kept;
}
