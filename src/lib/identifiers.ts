/**
 * Check digits and shapes for the identifiers printed on products. A misread OCR digit usually breaks the check
 * digit, so these tell a real number from a near miss. They never invent a value: each returns what the text
 * says, or nothing.
 */

const DIGITS_ONLY = /\D/g;

/** The Luhn check used by IMEIs and many card-style numbers: true when the digits sum to a multiple of ten. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits) || digits.length < 2) return false;
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/** An IMEI as digits only, without spaces, dashes or slashes. */
export function normalizeImei(value: string): string {
  return value.replace(DIGITS_ONLY, '');
}

/** True for 15 digits that pass the Luhn check. */
export function isValidImei(value: string): boolean {
  const digits = value.replace(DIGITS_ONLY, '');
  return digits.length === 15 && luhnValid(digits);
}

/** The first 15-digit run in a text that passes the IMEI check, or undefined. Spaces and dashes inside it are ignored. */
export function findImei(text: string): string | undefined {
  for (const match of text.matchAll(/\b(?:\d[ \t-]?){15}(?![ \t-]?\d)/g)) {
    const digits = match[0].replace(DIGITS_ONLY, '');
    if (digits.length === 15 && luhnValid(digits)) return digits;
  }
  return undefined;
}

/** A MAC address as `AA:BB:CC:DD:EE:FF`, or an empty string when the text is not twelve hexadecimal digits. */
export function normalizeMac(value: string): string {
  const hex = value.replace(/[^0-9a-f]/gi, '').toUpperCase();
  if (hex.length !== 12) return '';
  return hex.match(/.{2}/g)?.join(':') ?? '';
}

/** The first MAC address in a text, in `AA:BB:CC:DD:EE:FF` form. */
export function findMac(text: string): string | undefined {
  const match = /\b[0-9A-F]{2}(?:[:-][0-9A-F]{2}){5}\b/i.exec(text);
  return match ? normalizeMac(match[0]) : undefined;
}

const VIN_CHARS = /^[A-HJ-NPR-Z0-9]{17}$/;

/** A vehicle identification number: 17 characters, never I, O or Q. Upper-cased, or an empty string when it is not one. */
export function normalizeVin(value: string): string {
  const vin = value.replace(/[\s-]/g, '').toUpperCase();
  return VIN_CHARS.test(vin) ? vin : '';
}

/**
 * True when a GTIN (EAN-8, UPC-A, EAN-13 or GTIN-14) has the right check digit. A barcode read from a frame with
 * one digit wrong fails this, which is how a misread is told from a real code.
 */
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop() as number;
  let sum = 0;
  for (let index = digits.length - 1, weight = 3; index >= 0; index -= 1, weight = weight === 3 ? 1 : 3) {
    sum += (digits[index] as number) * weight;
  }
  return (10 - (sum % 10)) % 10 === check;
}

/**
 * A barcode number printed as digits under its bars (`4 006381 333931`, `0 36000 29145 2`), read from text. Only a
 * run of 12 to 14 digits whose check digit is right counts, since a misread digit breaks it. Used when the bars
 * themselves would not scan but the label's text was read.
 */
export function findGtinInText(text: string): string | undefined {
  for (const match of text.matchAll(/\b\d(?:[ \t]?\d){11,13}(?![ \t]?\d)/g)) {
    const digits = match[0].replace(/\D/g, '');
    if (isValidGtin(digits)) return digits;
  }
  return undefined;
}

/** The check digit a GTIN body needs, so a 12-digit run read off a label can be completed and tested. */
export function gtinCheckDigit(body: string): number | undefined {
  if (!/^\d+$/.test(body) || ![7, 11, 12, 13].includes(body.length)) return undefined;
  let sum = 0;
  for (let index = body.length - 1, weight = 3; index >= 0; index -= 1, weight = weight === 3 ? 1 : 3) {
    sum += Number(body[index]) * weight;
  }
  return (10 - (sum % 10)) % 10;
}
