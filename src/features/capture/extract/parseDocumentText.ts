import { extractedTaxIsUsable } from '@/domain/tax/taxPresets';
import { CATEGORY_KEYWORDS } from '@/features/catalog/logic/categoryKeywords';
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
  /** Whether that tax sits inside the price, on top of it, or is not shown. */
  priceTax?: 'included' | 'extra' | 'hidden';
  /** The product the receipt sold, when a line names it. Never the shop. */
  itemName?: string;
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
/** A decimal amount. The comma is the cents mark when it is the last separator, as on a VAT invoice. */
const MONEY = /(?:^|[^\d])[$£€]?\s?(\d{1,3}(?:[ \u00a0]\d{3})+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+|\d+)([.,])(\d{2})(?!\d)(?![.,]\d)/g;
/** Whole dollars, only when a currency symbol is printed and there are no cents. A year has no symbol. */
const WHOLE = /(?:^|[^\d])[$£€]\s?(\d{1,6})(?![\d.,])/g;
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

const PURCHASE_DATE = [
  /\border\s+placed\b(?!\s+by\b)/i,
  /\border\s+date\b/i,
  /\bdate\s+of\s+purchase\b/i,
  /\bpurchased\b/i,
  /\binvoice\s+date\b/i,
  /\bdocument\s+date\b/i,
];

/**
 * The day the item was bought. A date labelled as the order wins over a later invoice date, and a delivery
 * date is never used. With no label, the first plausible date in the text is used.
 */
export function findPurchaseDate(text: string, options: ParseOptions): string | undefined {
  const all = lines(text);
  for (const label of PURCHASE_DATE) {
    for (let index = 0; index < all.length; index += 1) {
      if (!label.test(all[index] ?? '')) continue;
      const found = findDate(`${all[index]} ${all[index + 1] ?? ''}`, options);
      if (found) return found;
    }
  }
  return findDate(text, options);
}

function moneyNumber(whole: string, cents: string): number {
  return Number(`${whole.replace(/[ .\u00a0,]/g, '')}.${cents}`);
}

function amountsOn(line: string): number[] {
  const decimals = [...line.matchAll(MONEY)]
    .map((match) => moneyNumber(match[1] ?? '', match[3] ?? ''))
    .filter((amount) => Number.isFinite(amount));
  if (decimals.length > 0) return decimals;
  return [...line.matchAll(WHOLE)]
    .map((match) => Number(match[1]))
    .filter((amount) => Number.isFinite(amount) && amount > 0);
}

/** A line that is only the figure, so it can belong to the label above it. `20%` is a rate, not an amount. */
const RATE_LINE = /^\s*\d{1,2}(?:\.\d+)?\s*%?\s*$/;

function bareAmount(line: string): number | undefined {
  const amounts = amountsOn(line);
  if (amounts.length !== 1) return undefined;
  const rest = line
    .replace(MONEY, ' ')
    .replace(WHOLE, ' ')
    .replace(/[$£€]/g, ' ')
    .replace(/\b(?:aud|usd|gbp|eur|nzd|cad)\b/gi, ' ')
    .replace(/[^A-Za-z]+/g, '');
  return rest === '' ? amounts[0] : undefined;
}

/** Amounts on the label line, or the figure printed in the cell below it. */
function labelledAmounts(line: string, next: string, after: string): number[] {
  const here = amountsOn(line);
  if (here.length > 0) return here;
  const below = bareAmount(next);
  if (below !== undefined) return [below];
  const underRate = RATE_LINE.test(next) ? bareAmount(after) : undefined;
  return underRate === undefined ? [] : [underRate];
}

const TOTAL_LABEL = /\b(?:grand\s+total|total(?:\s+(?:due|paid|amount|inc|incl|including|payable))?|amount\s+(?:due|paid|payable)|balance\s+due|eftpos|card\s+payment|visa|mastercard|paid)\b/i;
const NOT_THE_TOTAL = /\b(sub\s*-?\s*total|change|tendered|discount|saving|savings|rounding|points|surcharge)\b/i;
/** A line about tax is not the total, except the common "Total inc GST" form. */
const TAX_LINE = /\b(gst|tax)\b/i;
const TOTAL_INCLUDING_TAX = /total\s*\(?\s*(?:inc|incl|including)\b/i;

/** The amount paid. A grand total wins, because a gift card or similar can make it smaller than an earlier total. */
export function findTotal(text: string): number | undefined {
  const all = lines(text);
  const totals: number[] = [];
  const grand: number[] = [];
  for (let index = 0; index < all.length; index += 1) {
    const line = all[index] ?? '';
    if (!TOTAL_LABEL.test(line) || NOT_THE_TOTAL.test(line)) continue;
    if (TAX_LINE.test(line) && !TOTAL_INCLUDING_TAX.test(line)) continue;
    const amounts = labelledAmounts(line, all[index + 1] ?? '', all[index + 2] ?? '');
    if (/\bgrand\s+total\b/i.test(line)) grand.push(...amounts);
    else totals.push(...amounts);
  }
  const chosen = grand.length > 0 ? grand : totals;
  if (chosen.length === 0) return undefined;
  return Math.max(...chosen);
}

function smallerThan(amount: number, total: number | undefined): boolean {
  return amount > 0 && (total === undefined || amount < total);
}

/**
 * The ex-tax subtotal wearing a tax label. The figure itself is too big to be the tax, and the gap up to
 * the total is a plausible tax. A gift card can shrink the amount paid, so a printed tax is left alone
 * unless that gap is itself a plausible tax.
 */
function looksLikeExTaxSubtotal(amount: number, total: number | undefined): boolean {
  if (total === undefined || !smallerThan(amount, total)) return false;
  if (extractedTaxIsUsable(total, amount, true)) return false;
  const gap = Math.round((total - amount) * 100) / 100;
  return extractedTaxIsUsable(total, gap, true);
}

/**
 * Amounts that belong to a GST label. The cell under the label is usually the tax, but some receipts
 * print the ex-GST subtotal there and the tax on the line after it.
 */
function gstAmounts(line: string, next: string, after: string, total: number | undefined): number[] {
  const labelled = labelledAmounts(line, next, after).filter((amount) => smallerThan(amount, total));
  const amounts = [...labelled];
  const under = bareAmount(next);
  const following = bareAmount(after);
  if (under !== undefined && following !== undefined && under > following && smallerThan(following, total)) {
    const sumsToTotal = total !== undefined && Math.abs(under + following - total) <= 0.05;
    if (sumsToTotal || looksLikeExTaxSubtotal(under, total)) amounts.push(following);
  }
  const onLine = amountsOn(line).filter((amount) => smallerThan(amount, total));
  const beside = bareAmount(next);
  if (onLine.length === 1 && beside !== undefined && onLine[0] !== undefined && onLine[0] > beside) {
    const sumsToTotal = total !== undefined && Math.abs(onLine[0] + beside - total) <= 0.05;
    if (sumsToTotal || looksLikeExTaxSubtotal(onLine[0], total)) amounts.push(beside);
  }
  return amounts;
}

/**
 * The tax printed on the receipt. A GST or VAT label wins, including when the figure sits on the next line.
 * A price that merely says "incl. GST" is not the tax, and the ex-GST subtotal beside the tax is not either.
 */
export function findGst(text: string, total: number | undefined): number | undefined {
  const all = lines(text);
  const found: number[] = [];
  for (let index = 0; index < all.length; index += 1) {
    const line = all[index] ?? '';
    const next = all[index + 1] ?? '';
    if (/\b(?:gst|vat)\s+subtotal\b/i.test(line)) {
      const amounts = [...amountsOn(line), ...amountsOn(next)].filter((amount) => smallerThan(amount, total));
      if (amounts.length > 0) found.push(Math.min(...amounts));
      continue;
    }
    if (!/^\s*(?:gst|vat|sales\s+tax)\b/i.test(line) || /\b(?:excl(?:uding)?|before)\b/i.test(line)) continue;
    found.push(...gstAmounts(line, next, all[index + 2] ?? '', total));
  }
  const tax = found.filter((amount) => !looksLikeExTaxSubtotal(amount, total));
  if (tax.length === 0) return undefined;
  if (total !== undefined) {
    const expected = total / 11;
    const close = tax.find((amount) => Math.abs(amount - expected) <= 0.05);
    if (close !== undefined) return close;
  }
  return Math.min(...tax);
}

/**
 * Whether the tax sits inside the amount paid. A receipt that shows both an ex-tax column and an inc-tax total
 * is included: the amount paid is the inc-tax one. Nothing is guessed when the receipt never mentions tax.
 */
export function findPriceTax(text: string, gst: number | undefined, total: number | undefined): 'included' | 'extra' | 'hidden' | undefined {
  const flat = text.replace(/\s+/g, ' ');
  if (/\b(?:gst|vat|sales\s+tax)\b[^.]{0,24}\b(?:not\s+shown|n\/a)\b/i.test(flat)) return 'hidden';
  const included =
    /\b(?:incl(?:uding|\.)?|inc\.?|included|inclusive)\s+(?:of\s+|in\s+(?:the\s+)?(?:total\s+)?)?(?:gst|vat|sales\s+tax)\b/i.test(flat) ||
    /\b(?:gst|vat|sales\s+tax)\s+(?:incl(?:uding|\.)?|inc\.?|included|inclusive)\b/i.test(flat);
  const extra =
    /\b(?:plus|excluding|excl\.?)\s+(?:gst|vat|sales\s+tax)\b/i.test(flat) ||
    /\b(?:gst|vat|sales\s+tax)\s+(?:extra|excluded|excl\.?)\b/i.test(flat);
  // A 10% tax that is one eleventh of the amount paid is already inside that amount, even when a column is ex-tax.
  const inside =
    gst !== undefined && total !== undefined && total > gst && Math.abs(gst - total / 11) <= Math.max(0.05, total * 0.005);
  if (included || inside) return 'included';
  if (extra) return 'extra';
  return undefined;
}

const NOT_A_MERCHANT =
  /\b(tax\s+invoice|invoice|receipt|abn|acn|tel|phone|ph:|fax|www\.|http|@|store\s*#|register|cashier|date|time|order|customer\s+copy|thank|dispatch|payment|gift|summary|delivered|address|billing|delivery|document|page|question|description|qty|quantity|subtotal|mastercard|shipping|payable|gst|unit|sold\s+by|paid)\b/i;

function titleCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function shopWord(name: string): string {
  const word = name.trim();
  if (word === '') return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** A web shop printed as its address, such as amazon.com.au. */
function shopFromDomain(line: string): string | undefined {
  const domain = /\b([a-z0-9]{2,})\.(?:com\.au|co\.uk|com|net|org)\b/i.exec(line);
  if (!domain || /^(www|mail|email)$/i.test(domain[1] ?? '')) return undefined;
  return shopWord(domain[1] ?? '');
}

/** "Sold by Amazon Commercial Services Pty Ltd" is the shop Amazon, not the legal line and not the product. */
function shopFromSoldBy(line: string): string | undefined {
  const sold = /\bsold\s+by:?\s+([A-Za-z][A-Za-z0-9 &.'-]{1,60})/i.exec(line);
  if (!sold) return undefined;
  const raw = (sold[1] ?? '').replace(/\b(pty\.?\s*ltd\.?|pty|ltd|limited|inc|llc)\b\.?/gi, '').replace(/[,.\s]+$/g, '').trim();
  if (/\bamazon\b/i.test(raw)) return 'Amazon';
  const name = raw.replace(/\s+(au|uk|us)$/i, '').trim();
  if (name.length < 3 || name.length > 32) return undefined;
  return titleCase(name);
}

/**
 * The seller. A shop address or a "sold by" line is used wherever it sits. Otherwise the first line near the
 * top that reads like a name, rather than a number, address or heading.
 */
export function findMerchant(text: string): string | undefined {
  const all = lines(text);
  for (const line of all.slice(0, 12)) {
    const shop = shopFromDomain(line);
    if (shop) return shop;
  }
  for (const line of all) {
    const sold = shopFromSoldBy(line);
    if (sold) return sold;
  }
  for (const line of all.slice(12)) {
    const shop = shopFromDomain(line);
    if (shop) return shop;
  }
  for (const line of all.slice(0, 8)) {
    const letters = line.replace(/[^A-Za-z]/g, '').length;
    if (letters < 3 || line.length > 48) continue;
    if (letters < line.replace(/\s/g, '').length / 2) continue;
    if (NOT_A_MERCHANT.test(line) || /^\d/.test(line)) continue;
    return titleCase(line.replace(/\b(pty\.?\s*ltd\.?|pty|ltd|limited)\b\.?/gi, '').replace(/[\s,.\-*]+$/g, '').trim());
  }
  return undefined;
}

const PRODUCT_WORDS = Object.values(CATEGORY_KEYWORDS)
  .flat()
  .filter((word) => word.length >= 4)
  .sort((a, b) => b.length - a.length);

const HEADER_WORD =
  /^(description|qty|quantity|item|items|details|document|page|total|subtotal|gst|price|unit|rate|aud|usd|sold|order|date|invoice|receipt|tax|paid|payable|shipping|delivery|billing|address|amount|number|placed|summary|method|payment|gift|card|dispatch|questions|visit|www|no)$/i;

/** Words on the product line immediately before a product word. A heading, a price or a sentence ends it. */
function leadingWords(before: string): string {
  const words = before.trim().split(/\s+/).filter(Boolean);
  const folded = words.every((word) => word === word.toLowerCase());
  const kept: string[] = [];
  for (let index = words.length - 1; index >= 0 && kept.length < 6; index -= 1) {
    const raw = words[index] ?? '';
    if (/[.!?]/.test(raw)) break;
    const bare = raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9./+-]+$/g, '');
    if (bare === '' || /^\d/.test(bare) || HEADER_WORD.test(bare)) break;
    if (!folded && !/^[A-Z]/.test(bare) && !/\d/.test(bare)) break;
    kept.unshift(bare);
  }
  return kept.join(' ');
}

function presentName(phrase: string): string {
  return titleCase(phrase.replace(/\s+/g, ' ').replace(/[,:;|]+$/g, '').trim());
}

/**
 * What was bought, from the product line. The shop's own name is not a product. The phrase keeps the words
 * in front of the product word, so "Ninja BlendBoss Personal Smoothie Blender" stays and the spec dump after
 * the comma does not.
 */
export function findItemName(text: string): string | undefined {
  const flat = text.replace(/\s+/g, ' ').trim();
  let best: string | undefined;
  for (const word of PRODUCT_WORDS) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?:^|[^a-z0-9])(${escaped})(?![a-z0-9])`, 'ig');
    for (const match of flat.matchAll(pattern)) {
      const index = match.index ?? 0;
      const lead = leadingWords(flat.slice(Math.max(0, index - 80), index));
      const phrase = presentName(`${lead} ${match[1] ?? ''}`.trim());
      if (phrase.split(/\s+/).length < 2) continue;
      if (/\b(www|http|sold by|pty)\b/i.test(phrase)) continue;
      if (!best || phrase.length > best.length) best = phrase;
    }
  }
  return best;
}

const NOT_A_BRAND = /^(personal|portable|wireless|black|white|blue|red|new|the|pro|digital|smart|original|premium|home|kitchen)$/i;

/** The first word of the product line, when it reads as a maker and not as the kind of thing. */
function brandFromItem(name: string): string | undefined {
  const first = name.split(/\s+/)[0]?.replace(/[^A-Za-z0-9]/g, '') ?? '';
  if (first.length < 3 || /^\d/.test(first) || NOT_A_BRAND.test(first)) return undefined;
  if (PRODUCT_WORDS.includes(first.toLowerCase())) return undefined;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** A maker's code printed on the product line. An Amazon ASIN (B0…) is the shop's id, so it is left out. */
function productCode(text: string, name: string): string | undefined {
  const at = text.toLowerCase().indexOf(name.toLowerCase());
  if (at < 0) return undefined;
  const window = text.slice(at + name.length, at + name.length + 180).toUpperCase();
  const tokens = window.match(/\b[A-Z0-9][A-Z0-9-]{5,}\b/g) ?? [];
  return tokens.find((token) => /[A-Z]/.test(token) && /\d/.test(token) && !/^B0/.test(token) && !/^\d+[A-Z]$/.test(token));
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
  const itemName = kind === 'receipt' ? findItemName(text) : undefined;
  const modelNumber = findModel(text) ?? (itemName ? productCode(text, itemName) : undefined);
  const brand = findBrand(text) ?? (itemName ? brandFromItem(itemName) : undefined);
  if (serialNumber) found.serialNumber = serialNumber;
  if (modelNumber) found.modelNumber = modelNumber;
  if (brand) found.brand = brand;
  if (itemName) found.itemName = itemName;
  if (kind === 'label') {
    const facts = findLabelFacts(text);
    if (facts.length > 0) found.facts = facts;
  }

  if (kind === 'receipt') {
    const merchant = findMerchant(text);
    const purchaseDate = findPurchaseDate(text, options);
    const price = findTotal(text);
    const gst = findGst(text, price);
    const priceTax = findPriceTax(text, gst, price);
    if (merchant) found.merchant = merchant;
    if (purchaseDate) found.purchaseDate = purchaseDate;
    if (price !== undefined) found.price = price;
    if (gst !== undefined) found.gst = gst;
    if (priceTax) found.priceTax = priceTax;
    if (itemName && merchant && itemName.toLowerCase() === merchant.toLowerCase()) delete found.itemName;
  }
  return found;
}

/** True when nothing at all was found, so the screen can say so plainly. */
export function isEmptyExtraction(fields: ExtractedFields): boolean {
  return Object.values(fields).every((value) => value === undefined);
}