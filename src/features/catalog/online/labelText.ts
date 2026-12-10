import { findBrand, findModel, findSerial } from '@/features/capture/extract/parseDocumentText';

import { tidy } from './textClean';

/**
 * What a printed product label says, read from its text. This is the second half of a scan: the barcode or QR
 * names the product in a catalog, and the label names this particular box or unit (its style number, its batch,
 * its serial). Nothing here is guessed from a list of brands. A field is set only when the label says it with a
 * keyword or a recognisable shape, and a brand is set only after a product search agrees with it.
 */
export interface LabelReading {
  /** A brand the label states outright (`Brand: Makita`). A logo word is only a candidate. */
  brand?: string;
  /** Words and lines that might be the brand's logo, to be checked against a search. Best guess first. */
  brandCandidates: string[];
  /** The product's own name as printed, in readable case: `Progrid Omni 9`. */
  name?: string;
  /** The style, model or SKU number: `S101835-1003`. */
  modelNumber?: string;
  /** A real serial number or IMEI, labelled as such. */
  serialNumber?: string;
  /** A purchase-order, lot or batch number: `PO84700637748`. */
  batch?: string;
}

const MAX_LABEL_CHARS = 3000;
const MAX_CANDIDATES = 10;

/** Text an OCR pass produced, cut to a size the parsers can handle. */
export function trimLabelText(text: string): string {
  return text.replace(/\r/g, '').trim().slice(0, MAX_LABEL_CHARS);
}

function linesOf(text: string): string[] {
  return trimLabelText(text)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');
}

/** A purchase order, as printed (`PO#4700637748`) or as a reader often returns it (`PO84700637748`). */
const PO_NUMBER = /\bP\.?\s?[O0]\.?\s*(#?)\s*[:.-]?\s*(\d{6,14})\b/i;
const LOT_NUMBER = /\b(?:lot|batch)\s*(?:no\.?|number|num|#)?\s*[:#.-]?\s*([A-Z0-9][A-Z0-9-]{3,19})\b/i;
const MODEL_LABEL =
  /\b(?:model|style|article|art\.?|sku|item|ref|reference|cat\.?|catalog(?:ue)?|product|part|mod\.?)\s*(?:no\.?|number|num|#|code|id|name)?\s*[:#.-]\s*([A-Z0-9][A-Z0-9\-/.]{2,24})\b/i;

const hasDigit = (value: string): boolean => /\d/.test(value);

function edgeTrim(token: string): string {
  return token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
}

/** A rating or a measure (`220-240V`, `500ML`, `45W`) is not a model number. */
const MEASURE = /^\d+(?:-\d+)?[A-Z]{1,3}$/i;
const PO_TOKEN = /^P\.?O\.?#?\d+$/i;

/** How much a bare token looks like a style or model code. Zero means it does not. */
function codeScore(raw: string): number {
  const token = edgeTrim(raw);
  if (token.length < 5 || token.length > 20) return 0;
  if (!/^[A-Za-z0-9][A-Za-z0-9\-/]*[A-Za-z0-9]$/.test(token)) return 0;
  const digits = (token.match(/\d/g) ?? []).length;
  const letters = (token.match(/[A-Za-z]/g) ?? []).length;
  if (digits < 3 || letters < 1) return 0;
  if (MEASURE.test(token) || PO_TOKEN.test(token)) return 0;
  let score = 1;
  if (/[A-Za-z0-9]-[A-Za-z0-9]/.test(token)) score += 2;
  if (/^[A-Za-z]/.test(token)) score += 1;
  if (digits >= 4) score += 1;
  if (token.length >= 7) score += 1;
  // The classic model shape: a few letters, then the number, then maybe a suffix (`BES870`, `DHP486Z`).
  if (/^[A-Za-z]{2,5}\d{3,}[A-Za-z]{0,4}$/.test(token)) score += 1;
  return score;
}

function isCodeToken(token: string): boolean {
  const bare = edgeTrim(token);
  return codeScore(token) >= 3 || PO_TOKEN.test(bare) || /^\d{8,14}$/.test(bare);
}

function upper(value: string): string {
  return value.toUpperCase();
}

/** The style number: a labelled one if the label has it, otherwise the best code-shaped word. */
function findStyle(text: string, exclude: readonly string[]): string | undefined {
  const stated = findModel(text);
  if (stated) return stated;
  for (const line of linesOf(text)) {
    const labelled = MODEL_LABEL.exec(line)?.[1];
    if (labelled && hasDigit(labelled)) return upper(edgeTrim(labelled));
  }
  const taken = new Set(exclude.map((value) => value.toUpperCase()));
  let best: { token: string; score: number } | undefined;
  for (const line of linesOf(text)) {
    for (const word of line.split(' ')) {
      const score = codeScore(word);
      const token = edgeTrim(word);
      if (score < 3 || taken.has(token.toUpperCase())) continue;
      if (!best || score > best.score) best = { token, score };
    }
  }
  return best ? upper(best.token) : undefined;
}

function findBatch(text: string): string | undefined {
  for (const line of linesOf(text)) {
    const po = PO_NUMBER.exec(line);
    if (po) return `PO${po[1]}${po[2]}`;
  }
  for (const line of linesOf(text)) {
    const lot = LOT_NUMBER.exec(line)?.[1];
    if (lot && hasDigit(lot)) return upper(lot);
  }
  return undefined;
}

/** Words that sit on almost every label and say nothing about the product. */
const BOILERPLATE =
  /^(?:made\s+in|product\s+of|imported|designed|assembled|distributed|manufactured|warning|caution|size|colou?r|style|model|serial|qty|quantity|pcs|pieces|weight|net|gross|barcode|www|tel|phone|fax|e-?mail|recycle|registered|warranty|please|scan|learn|visit|for\s+more)\b/i;

/** Upper-case words become Capitalised; short ones (`HP`, `JBL`) and codes keep their case. */
function readableCase(text: string): string {
  return text
    .split(' ')
    .map((word) => {
      if (word !== word.toUpperCase() || hasDigit(word) || word.length <= 3) return word;
      return word[0] + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/** A line of the label that reads like a name or a logo, with codes and trademark marks taken out. */
function nameLike(line: string): string | undefined {
  const text = line
    .replace(/[™®©]/g, ' ')
    .split(' ')
    .filter((word) => word !== '' && !isCodeToken(word))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length < 3 || text.length > 40) return undefined;
  if (/[/:@#_=]|www\.|https?:|\.(?:com|net|org)\b/i.test(text)) return undefined;
  if (BOILERPLATE.test(text)) return undefined;
  const letters = (text.match(/[A-Za-z]/g) ?? []).length;
  const visible = text.replace(/\s/g, '').length;
  if (letters < 3 || letters / visible < 0.6) return undefined;
  // Short words alone (`USA`, `EUR 43`, `UK 8.5`) are units and countries, not a name or a logo.
  if (!text.split(' ').some((word) => (word.match(/[A-Za-z]/g) ?? []).length >= 4)) return undefined;
  return text;
}

/** The brand named by a website printed on the label (`www.saucony.com`), as a candidate only. */
function domainBrand(text: string): string | undefined {
  const match = /(?:https?:\/\/)?(?:www\.)?([a-z0-9][a-z0-9-]{2,})\.(?:com|net|org|co\.[a-z]{2}|com\.[a-z]{2})\b/i.exec(text);
  return match ? readableCase(match[1].replace(/-/g, ' ').toUpperCase()) : undefined;
}

/** Words directly before a trademark mark (`Ninja®`). */
function markedBrands(text: string): string[] {
  return [...text.matchAll(/([A-Za-z][A-Za-z0-9&'-]{1,20})\s*[™®]/g)].map((match) => match[1]);
}

function pickName(lines: readonly string[]): string | undefined {
  let best: { text: string; score: number } | undefined;
  lines.forEach((text, index) => {
    const words = text.split(' ');
    if (words.length < 2) return;
    const letters = (text.match(/[A-Za-z]/g) ?? []).length;
    // A model name usually ends in a number (`Omni 9`), which a company line or a colour never does.
    const score = letters + (words.some((word) => /^\d{1,3}$/.test(word)) ? 10 : 0) - index * 0.01;
    if (!best || score > best.score) best = { text, score };
  });
  return best ? readableCase(best.text) : undefined;
}

function candidatesFrom(lines: readonly string[], name: string | undefined, text: string): string[] {
  const found: string[] = [];
  const add = (value: string | undefined) => {
    const clean = value ? tidy(value) : '';
    if (clean.length < 2) return;
    if (!found.some((entry) => entry.toLowerCase() === clean.toLowerCase())) found.push(readableCase(clean));
  };
  for (const mark of markedBrands(text)) add(mark);
  add(domainBrand(text));
  for (const line of lines) {
    if (name && readableCase(line) === name) continue;
    add(line);
    for (const word of line.split(' ')) if ((word.match(/[A-Za-z]/g) ?? []).length >= 4) add(word);
  }
  return found.slice(0, MAX_CANDIDATES);
}

/** Reads a label's text. Missing fields are simply absent. */
export function parseLabelText(rawText: string): LabelReading {
  const text = trimLabelText(rawText);
  const reading: LabelReading = { brandCandidates: [] };
  if (text === '') return reading;

  const serial = findSerial(text);
  const batch = findBatch(text);
  const style = findStyle(text, [serial ?? '', batch ?? '']);
  const brand = findBrand(text);
  if (serial) reading.serialNumber = serial;
  if (batch) reading.batch = batch;
  if (style) reading.modelNumber = style;
  if (brand) reading.brand = brand;

  const lines = linesOf(text)
    .map(nameLike)
    .filter((line): line is string => line !== undefined);
  const name = pickName(lines);
  if (name) reading.name = name;
  reading.brandCandidates = candidatesFrom(lines, name, text);
  return reading;
}

/** True when the label names this unit: a model, a serial or a batch, or a stated brand with a product name. */
export function labelHasIdentity(reading: LabelReading): boolean {
  return Boolean(reading.modelNumber || reading.serialNumber || reading.batch || (reading.brand && reading.name));
}

/** The title words a search result must share with the label before it can vouch for a brand. */
function words(value: string): string[] {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== '');
}

export interface TitledProduct {
  title: string;
  brand?: string;
}

/** How many listings put `candidate` in front of the label's own name or model words. */
function votesFor(candidate: string, key: readonly string[], listings: readonly TitledProduct[]): number {
  const own = words(candidate);
  const phrase = own.join(' ');
  // The candidate may be printed inside the name line (`Breville the Barista Express`), so it is not matched against itself.
  const rest = key.filter((word) => !own.includes(word));
  if (phrase === '' || rest.length === 0) return 0;
  const needed = Math.max(1, Math.ceil(rest.length * 0.6));
  let votes = 0;
  for (const listing of listings) {
    const tokens = words(listing.title);
    const present = rest.filter((word) => tokens.includes(word));
    if (present.length < needed) continue;
    const start = Math.min(...present.map((word) => tokens.indexOf(word)));
    const before = ` ${tokens.slice(0, start).join(' ')} `;
    if (before.includes(` ${phrase} `)) votes += 1;
    else if (listing.brand && words(listing.brand).join(' ') === phrase) votes += 2;
  }
  return votes;
}

/**
 * The brand that product listings put in front of this label's product name. A label shows a logo, not a field
 * called "brand", so a word on the label counts as the brand only when listings for the same name or model
 * lead with it. No list of brands is involved: a word that no listing agrees on is dropped.
 */
export function brandFromListings(reading: LabelReading, listings: readonly TitledProduct[]): string | undefined {
  const key = words(reading.name ?? reading.modelNumber ?? '');
  if (key.length === 0 || reading.brandCandidates.length === 0) return undefined;

  let best: { candidate: string; votes: number } | undefined;
  for (const candidate of reading.brandCandidates) {
    const count = votesFor(candidate, key, listings);
    if (count === 0) continue;
    const longer = best && count === best.votes && words(candidate).length > words(best.candidate).length;
    if (!best || count > best.votes || longer) best = { candidate, votes: count };
  }
  return best?.candidate;
}

/** The label words tried as a brand when listings for the bare name do not name one. Each costs a search. */
const MAX_BRAND_PROBES = 2;

/**
 * Finds the brand behind a logo with product searches, with no list of brands. It searches the bare name first:
 * listings that lead with a label word vouch for it. Search that only completes what is typed (most keyless
 * product catalogs) does not name a brand there, so the first few label words are also tried in front of the name.
 * A real brand has completions (`Saucony Progrid Omni 9 Black`); a colour or a size word has none. When several
 * words pass, the shortest wins, since `Saucony` is the brand and `Saucony Originals` a line within it.
 */
export async function brandFromSearch(
  reading: LabelReading,
  search: (query: string) => Promise<readonly TitledProduct[]>
): Promise<string | undefined> {
  const name = reading.name ?? reading.modelNumber;
  const key = words(name ?? '');
  if (!name || key.length === 0 || reading.brandCandidates.length === 0) return undefined;

  const probes = reading.brandCandidates.slice(0, MAX_BRAND_PROBES);
  const ask = (query: string) => search(query).catch(() => [] as readonly TitledProduct[]);
  const [plain, ...fronted] = await Promise.all([ask(name), ...probes.map((candidate) => ask(`${candidate} ${name}`))]);

  const named = brandFromListings(reading, plain);
  if (named) return named;

  let best: string | undefined;
  probes.forEach((candidate, index) => {
    if (votesFor(candidate, key, fronted[index]) === 0) return;
    if (!best || words(candidate).length < words(best).length) best = candidate;
  });
  return best;
}
