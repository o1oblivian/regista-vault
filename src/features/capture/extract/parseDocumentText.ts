import { isValidIsoDate } from '@/lib/dates';

import { findLabelFacts, type LabelFact } from './labelFacts';

/**
 * What can be read off a receipt, an invoice or a product label. Every field is optional: the reader only says
 * what it actually found, and the owner can change all of it.
 */
export interface ExtractedFields {
  /** The seller, as printed at the top of the receipt. */
  merchant?: string;
  brand?: string;
  modelNumber?: string;
  serialNumber?: string;
  /** `YYYY-MM-DD`. */
  purchaseDate?: string;
  /** The amount paid, in whole currency units. */
  price?: number;
  /** The GST (or other tax) line, when the receipt prints one. */
  gst?: number;
  /** What a product label states beyond its codes: IMEI, size, colour, rating, date. Named as the category fields are. */
  facts?: LabelFact[];
}

export type DocumentKindHint = 'receipt' | 'label';

export interface ParseOptions {
  /** The current date as `YYYY-MM-DD`; a receipt cannot be dated after it. */
  today: string;
  /** Receipts print the day first in Australia; set false for month-first text. Defaults to day first. */
  dayFirst?: boolean;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONEY = /(?:^|[^\d.,])\$?\s?((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})(?!\d)/g;
const OLDEST_YEAR_OFFSET = 30;

const lines = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function fullYear(year: number): number {
  if (year >= 100) return year;
  return year >= 70 ? 1900 + year : 2000 + year;
}

function acceptableDate(year: number, month: number, day: number, today: string): string | undefined {
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  if (!isValidIsoDate(iso)) return undefined;
  if (iso > today) return undefined;
  const earliest = Number(today.slice(0, 4)) - OLDEST_YEAR_OFFSET;
  return year >= earliest ? iso : undefined;
}

/** The first plausible purchase date in the text, or undefined. A date in the future is never accepted. */
export function findDate(text: string, { today, dayFirst = true }: ParseOptions): string | undefined {
  const candidates: string[] = [];

  for (const match of text.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
    const found = acceptableDate(Number(match[1]), Number(match[2]), Number(match[3]), today);
    if (found) candidates.push(found);
  }

  for (const match of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/g)) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = fullYear(Number(match[3]));
    const [day, month] = dayFirst ? [first, second] : [second, first];
    const found = acceptableDate(year, month, day, today) ?? acceptableDate(year, day, month, today);
    if (found) candidates.push(found);
  }

  const named = /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{2}|\d{4})\b/g;
  for (const match of text.matchAll(named)) {
    const month = MONTHS.indexOf(match[2].slice(0, 3).toLowerCase()) + 1;
    if (month === 0) continue;
    const found = acceptableDate(fullYear(Number(match[3])), month, Number(match[1]), today);
    if (found) candidates.push(found);
  }

  const monthFirst = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g;
  for (const match of text.matchAll(monthFirst)) {
    const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase()) + 1;
    if (month === 0) continue;
    const found = acceptableDate(Number(match[3]), month, Number(match[2]), today);
    if (found) candidates.push(found);
  }

  return candidates[0];
}

function amountsOn(line: string): number[] {
  return [...line.matchAll(MONEY)].map((match) => Number(match[1].replace(/,/g, '')));
}

const TOTAL_LABEL = /\b(grand\s+total|total\s+(?:due|paid|amount|inc|incl|including|payable)?|amount\s+(?:due|paid)|balance\s+due|eftpos|card\s+payment|visa|mastercard|paid)\b/i;
const NOT_THE_TOTAL = /\b(sub\s*-?\s*total|change|tendered|discount|saving|savings|rounding|points|surcharge)\b/i;
/** A line about tax is not the total, except the common "Total inc GST" form. */
const TAX_LINE = /\b(gst|tax)\b/i;
const TOTAL_INCLUDING_TAX = /total\s*\(?\s*(?:inc|incl|including)\b/i;

/** The amount paid: the largest figure on a line labelled as the total, never a subtotal, tax or change line. */
export function findTotal(text: string): number | undefined {
  const totals: number[] = [];
  for (const line of lines(text)) {
    if (!TOTAL_LABEL.test(line) || NOT_THE_TOTAL.test(line)) continue;
    if (TAX_LINE.test(line) && !TOTAL_INCLUDING_TAX.test(line)) continue;
    totals.push(...amountsOn(line));
  }
  if (totals.length === 0) return undefined;
  return Math.max(...totals);
}

/** The tax printed on the receipt ("GST included in total $12.34"), when it is smaller than the total. */
export function findGst(text: string, total: number | undefined): number | undefined {
  for (const line of lines(text)) {
    if (!/\b(gst|tax)\b/i.test(line) || /\b(excl|ex\s*gst|before)\b/i.test(line)) continue;
    const found = amountsOn(line).find((amount) => amount > 0 && (total === undefined || amount < total));
    if (found !== undefined) return found;
  }
  return undefined;
}

const NOT_A_MERCHANT =
  /\b(tax\s+invoice|invoice|receipt|abn|acn|tel|phone|ph:|fax|www\.|http|@|store\s*#|register|cashier|date|time|order|customer\s+copy|thank)\b/i;

function titleCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

/** The seller: the first line near the top that reads like a name rather than a number, address or heading. */
export function findMerchant(text: string): string | undefined {
  for (const line of lines(text).slice(0, 8)) {
    const letters = line.replace(/[^A-Za-z]/g, '').length;
    if (letters < 3 || line.length > 48) continue;
    if (letters < line.replace(/\s/g, '').length / 2) continue;
    if (NOT_A_MERCHANT.test(line) || /^\d/.test(line)) continue;
    return titleCase(line.replace(/\b(pty\.?\s*ltd\.?|pty|ltd|limited)\b\.?/gi, '').replace(/[\s,.\-*]+$/g, '').trim());
  }
  return undefined;
}

/**
 * Every way a plate words "serial number": `Serial No.`, `Serial Number`, `Serial#`, `S/N`, `S.N.`, `Ser. No.`, `SER`, `SN`.
 * The word must end where a letter or digit would continue it, so `SNOW` and `SN12345678` are not keywords. A plain
 * `\b` is wrong here: after the dot in `No.` there is no word boundary, so `Serial No.: X` would never match.
 */
const SERIAL_WORD = String.raw`(?:serial\s*(?:no\.?|number|num|#)?|s\/n|s\.n\.?|ser\.?\s*no\.?|ser\.?|sn)(?![A-Za-z0-9])`;
/** What may sit between a keyword and its value: a colon, dot, hash or dash, in any mix, with spaces around them. */
const LABEL_GAP = String.raw`(?:\s*[:#.\-]){0,3}\s*`;
const MODEL_WORD = String.raw`(?:model\s*(?:no\.?|number|num|#|name)?|mod\.?|type\s*no\.?|part\s*(?:no\.?|number))(?![A-Za-z0-9])`;

const SERIAL_LABEL = new RegExp(String.raw`\b${SERIAL_WORD}${LABEL_GAP}([A-Z0-9][A-Z0-9\-]{4,29})\b`, 'i');
const IMEI_LABEL = /\bimei\s*\d?\s*[:#.\-]?\s*((?:\d[ \t-]?){14}\d)(?!\d)/i;
/** A serial keyword with nothing after it on the line: the number is on the next line, or in the next cell. */
const SERIAL_KEY_ALONE = new RegExp(String.raw`\b${SERIAL_WORD}(?:\s*[:#.\-])*\s*$`, 'i');
const SERIAL_VALUE_LINE = /^([A-Z0-9][A-Z0-9\-]{4,29})\b/i;
const MODEL_KEY_ALONE = new RegExp(String.raw`\b${MODEL_WORD}(?:\s*[:#.\-])*\s*$`, 'i');
const MODEL_VALUE_LINE = /^([A-Z0-9][A-Z0-9\-/.]{2,24})\b/i;
const MODEL_LABEL = new RegExp(String.raw`\b${MODEL_WORD}${LABEL_GAP}([A-Z0-9][A-Z0-9\-/.]{2,24})\b`, 'i');
const BRAND_LABEL = /\b(?:brand|manufacturer|mfr\.?|made\s+by)\b\s*[:\-]\s*([A-Za-z][A-Za-z0-9 &.'-]{1,28})$/i;

/** A real serial has at least one digit; this keeps "SERIAL NUMBER" or "SN-LABEL" words from being read as one. */
const hasDigit = (value: string): boolean => /\d/.test(value);

/**
 * The serial number. A labelled serial wins; an IMEI is only the answer when the label has no serial (a phone's IMEI
 * is also kept in its own IMEI field). A keyword alone on a line takes the number from the line below it.
 */
export function findSerial(text: string): string | undefined {
  const all = lines(text);
  let imei: string | undefined;
  for (const [index, line] of all.entries()) {
    const serial = SERIAL_LABEL.exec(line)?.[1];
    if (serial && hasDigit(serial)) return serial.toUpperCase();
    if (SERIAL_KEY_ALONE.test(line)) {
      const below = SERIAL_VALUE_LINE.exec(all[index + 1] ?? '')?.[1];
      if (below && hasDigit(below)) return below.toUpperCase();
    }
    const digits = IMEI_LABEL.exec(line)?.[1]?.replace(/\D/g, '');
    if (digits && !imei) imei = digits;
  }
  return imei;
}

export function findModel(text: string): string | undefined {
  const all = lines(text);
  for (const [index, line] of all.entries()) {
    const model = MODEL_LABEL.exec(line)?.[1];
    if (model && hasDigit(model)) return model.toUpperCase().replace(/[.\-/]+$/g, '');
    if (MODEL_KEY_ALONE.test(line)) {
      const below = MODEL_VALUE_LINE.exec(all[index + 1] ?? '')?.[1];
      if (below && hasDigit(below)) return below.toUpperCase().replace(/[.\-/]+$/g, '');
    }
  }
  return undefined;
}

export function findBrand(text: string): string | undefined {
  for (const line of lines(text)) {
    const brand = BRAND_LABEL.exec(line)?.[1]?.trim();
    if (brand) return titleCase(brand);
  }
  return undefined;
}

/**
 * Reads what it can from the text of a receipt or a product label. It only reports fields it found with a
 * clear label or position, and never guesses: a price comes only from a line marked as the total.
 */
export function parseDocumentText(text: string, kind: DocumentKindHint, options: ParseOptions): ExtractedFields {
  const found: ExtractedFields = {};
  const serialNumber = findSerial(text);
  const modelNumber = findModel(text);
  const brand = findBrand(text);
  if (serialNumber) found.serialNumber = serialNumber;
  if (modelNumber) found.modelNumber = modelNumber;
  if (brand) found.brand = brand;
  if (kind === 'label') {
    const facts = findLabelFacts(text);
    if (facts.length > 0) found.facts = facts;
  }

  if (kind === 'receipt') {
    const merchant = findMerchant(text);
    const purchaseDate = findDate(text, options);
    const price = findTotal(text);
    const gst = findGst(text, price);
    if (merchant) found.merchant = merchant;
    if (purchaseDate) found.purchaseDate = purchaseDate;
    if (price !== undefined) found.price = price;
    if (gst !== undefined) found.gst = gst;
  }
  return found;
}

/** True when nothing at all was found, so the screen can say so plainly. */
export function isEmptyExtraction(fields: ExtractedFields): boolean {
  return Object.values(fields).every((value) => value === undefined);
}