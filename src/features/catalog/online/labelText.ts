import { findBrand, findModel, findSerial } from '@/features/capture/extract/parseDocumentText';

import { findLabelFacts, type LabelFact } from '@/features/capture/extract/labelFacts';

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
  /** The other details the label states (IMEI, size, colour, rating, date), named as the category fields are. */
  facts?: LabelFact[];
}

const MAX_LABEL_CHARS = 3000;
const MAX_CANDIDATES = 10;

/** Text an OCR pass produced, cut to a size the parsers can handle. */
export function trimLabelText(text: string): string {
  return text.replace(/\r/g, '').trim().slice(0, MAX_LABEL_CHARS);
}

/**
 * A code printed across two lines (`S` then `101835-1003`, or `S101835-` then `1003`) is one code. Joining it stops
 * the leftover letter being stuck on the end of the product name.
 */
function rejoinSplits(text: string): string {
  return trimLabelText(text)
    .replace(/-\s*\n\s*/g, '-')
    .replace(/(^|\s)([A-Za-z])\s*\n\s*(\d)/g, '$1$2$3')
    .replace(/\b([A-Za-z])\s+(\d{5,}(?:-\d+)?|\d+-\d{3,})\b/g, '$1$2');
}

function linesOf(text: string): string[] {
  return text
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
  // One line or split over two (`PO` then the digits). Flattening keeps both.
  const flat = text.replace(/\n/g, ' ');
  const po = PO_NUMBER.exec(flat);
  if (po) return `PO${po[1]}${po[2]}`;
  for (const line of linesOf(text)) {
    const lot = LOT_NUMBER.exec(line)?.[1];
    if (lot && hasDigit(lot)) return upper(lot);
  }
  return undefined;
}

/**
 * A product name does not end in a single leftover letter (`Progrid Omni 9 S`). That letter is the style code
 * wrapping onto the name line. A real word, and a name that simply ends in a letter (`Galaxy S`), stays.
 */
export function wholeProductName(name: string, modelNumber?: string): string {
  const words = name.replace(/\s+/g, ' ').trim().split(' ').filter((word) => word !== '');
  if (words.length < 2) return words.join(' ');
  const last = words[words.length - 1];
  const prev = words[words.length - 2];
  const strayLetter = /^[A-Za-z]$/.test(last) && /^\d{1,3}$/.test(prev);
  const modelStartsWithIt = !modelNumber || modelNumber.toUpperCase().startsWith(last.toUpperCase());
  if (strayLetter && modelStartsWithIt) return words.slice(0, -1).join(' ');
  const glued = /^(.+\d)([A-Za-z])$/.exec(last);
  if (glued && modelNumber && modelNumber.toUpperCase().startsWith(glued[2].toUpperCase())) {
    return [...words.slice(0, -1), glued[1]].join(' ');
  }
  return words.join(' ');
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

/** Section headings on a box or a leaflet: they label a block of text and never name the product. */
const HEADING =
  /\b(?:benefits?|specifications?|specs|features?|description|instructions?|contents?|ingredients?|directions?|dimensions?|overview|information|details|guarantee|disclaimer|installation|assembly|how\s+to|what'?s\s+in)\b/i;

/** Certification and claim lines ("ETL Certified safe", "CE approved"): marks on the box, never its name. */
const CLAIM = /\b(?:certified|certification|approved|compliant|complies|tested|guaranteed|warranty|rated|listed\s+by)\b/i;

/** A specification row: it opens with a spec word ("Voltage 240V AC"), or is mostly measurements ("240V 50Hz 1000W"). */
const SPEC_OPENING =
  /^(?:voltage|power|wattage|watts?|frequency|capacity|weight|dimensions?|colou?r|size|material|rating|input|output|current|length|width|height|diameter|cap\s+type|fitting|ip\s?\d)\b/i;

function readsAsSpecification(text: string): boolean {
  if (SPEC_OPENING.test(text)) return true;
  const measures = text.match(/\b\d+(?:\.\d+)?\s?(?:V|VAC|VDC|Hz|W|kW|A|mA|Ah|mAh|mm|cm|kg|g|ml|L)\b/gi) ?? [];
  return measures.length >= 2;
}

/** Small words that hold a sentence together. A product name has at most one of them, and a capital on it. */
const SENTENCE_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'for', 'from', 'has', 'have', 'in', 'is', 'it', 'its', 'most',
  'not', 'of', 'on', 'or', 'our', 'that', 'the', 'this', 'to', 'when', 'will', 'with', 'you', 'your',
]);

/**
 * A line that is copy rather than a name: a bullet point, a sentence that ends in punctuation, a phrase of small
 * words or of lower-case words ("Provides instant and comfortable warmth"). A name is written in capitals.
 */
function readsAsSentence(raw: string, text: string): boolean {
  if (/^\s*[•·*▪●○◦‣>–—-]\s*\S/.test(raw)) return true;
  if (/[.,;:!?]\s*$/.test(text) || text.includes(';')) return true;
  const words = text.split(' ').filter((word) => word !== '');
  if (words.length > 6) return true;
  if (words.filter((word) => SENTENCE_WORDS.has(word)).length >= 2) return true;
  const rest = words.slice(1).filter((word) => /[A-Za-z]/.test(word));
  return rest.length >= 3 && rest.filter((word) => /^[a-z]/.test(word)).length / rest.length >= 0.5;
}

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
function stripAddress(text: string): string {
  if (!looksLikeStreetAddress(text)) return text;
  const words = text.split(' ').filter((word) => word !== '');
  const cut = addressStart(words);
  if (cut <= 0) return '';
  const kept = words.slice(0, cut).join(' ').replace(/[,\s]+$/, '').trim();
  if (kept === '' || looksLikeStreetAddress(kept)) return '';
  return kept;
}

/** A line of the label that reads like a name or a logo, with codes and trademark marks taken out. */
function nameLike(line: string): string | undefined {
  const cleaned = line
    .replace(/[™®©]/g, ' ')
    .split(' ')
    .filter((word) => word !== '' && !isCodeToken(word))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const text = stripAddress(cleaned);
  if (text.length < 3 || text.length > 48) return undefined;
  if (/[/:@#_=]|www\.|https?:|\.(?:com|net|org)\b/i.test(text)) return undefined;
  if (BOILERPLATE.test(text) || HEADING.test(text) || CLAIM.test(text) || readsAsSpecification(text)) return undefined;
  if (readsAsSentence(line, text) || looksLikeStreetAddress(text)) return undefined;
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

/** An Amazon warehouse or product code: `X0018ZC68F`, `B07XJ8C8F5`. The title is printed right beside it. */
const MARKETPLACE_CODE = /^(?:X00|B0)[A-Z0-9]{7,8}$/;
/** The country a marketplace label starts its title with: `AU GOTCOZY Air Heated Underblanket`. */
const MARKETPLACE_PREFIX = /^(?:AU|US|UK|CA|DE|FR|IT|ES|JP|IN|MX|AE|SA|SG|NL|SE|PL|TR|BR|EG)\s+(?=\S.*\s)/;
/** A rating or size printed on the line after the name (`275W`, `1.7L`, `500GB`), which belongs to it. */
const TRAILING_MEASURE = /^\d+(?:\.\d+)?\s?(?:W|kW|V|A|Ah|mAh|L|ml|mL|g|kg|mm|cm|m|GB|TB|Hz|in|inch|")$/i;

interface NameLine {
  /** Position among every line of the label, so a neighbour can be found. */
  index: number;
  text: string;
}

/**
 * The product's own name. It is a short line in capitals, either printed right beside a code (a style number, a
 * serial, a barcode's text) or among the first lines of the label. Anything else is copy or a slogan, and a
 * label with no line like that has no name here: the form is then left for the person or a catalog to fill.
 */
function pickName(
  candidates: readonly NameLine[],
  all: readonly string[],
  codes: readonly boolean[],
  /** True when the label carries a model, serial, batch or brand of its own, so it is a product label at all. */
  identified: boolean
): string | undefined {
  let best: { line: NameLine; score: number; rank: number; beside: boolean } | undefined;
  candidates.forEach((line, rank) => {
    const words = line.text.split(' ');
    if (words.length < 2 || looksLikeStreetAddress(line.text)) return;
    const beside = codes[line.index - 1] === true || codes[line.index + 1] === true;
    // A first line with no code beside it, on a label with no code of its own, is as likely a slogan ("MAXIMUM
    // WARMTH") as a name. A blank Name that the person fills is better than a wrong one.
    if (!beside && !identified) return;
    // A tagline with an ampersand ("MAXIMUM WARMTH & SAFETY") is a selling line, not a name.
    if (!beside && /&/.test(line.text)) return;
    // A model name usually ends in a number (`Omni 9`), which a company line or a colour never does.
    const numbered = words.some((word) => /^\d{1,3}$/.test(word));
    if (!beside && rank >= (numbered ? 3 : 2)) return;
    const score = (beside ? 8 : 0) + (numbered ? 3 : 0) + (words.length <= 4 ? 2 : 0) + Math.max(0, 4 - rank);
    if (!best || score > best.score) best = { line, score, rank, beside };
  });
  if (!best) return undefined;

  let text = best.line.text;
  const above = all[best.line.index - 1] ?? '';
  const below = all[best.line.index + 1] ?? '';
  const marketplaceCode = MARKETPLACE_CODE.test(edgeTrim(above)) || MARKETPLACE_CODE.test(edgeTrim(below));
  if (best.beside && marketplaceCode && MARKETPLACE_PREFIX.test(text)) text = text.replace(MARKETPLACE_PREFIX, '');
  if (TRAILING_MEASURE.test(below.trim()) && !/\d\s?(?:W|V|L|ml|g|kg|GB|TB)\b/i.test(text)) text = `${text} ${below.trim()}`;
  return readableCase(text);
}

/** True for a line that is a code and nothing else, or that carries one of the label's own numbers. */
function isCodeLine(line: string, numbers: readonly string[]): boolean {
  const upperLine = line.toUpperCase();
  if (numbers.some((value) => value !== '' && upperLine.includes(value.toUpperCase()))) return true;
  const words = line.split(' ').filter((word) => word !== '');
  return words.length > 0 && words.every((word) => isCodeToken(word) || MARKETPLACE_CODE.test(edgeTrim(word)));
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
  const text = rejoinSplits(rawText);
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
  const facts = findLabelFacts(text);
  if (facts.length > 0) reading.facts = facts;

  const all = linesOf(text);
  const candidates: NameLine[] = [];
  all.forEach((line, index) => {
    const named = nameLike(line);
    if (named) candidates.push({ index, text: named });
  });
  const numbers = [serial ?? '', batch ?? '', style ?? ''];
  const name = pickName(
    candidates,
    all,
    all.map((line) => isCodeLine(line, numbers)),
    Boolean(serial || batch || style || brand)
  );
  if (name) reading.name = wholeProductName(name, style);
  reading.brandCandidates = candidatesFrom(
    candidates.map((line) => line.text),
    name,
    text
  );
  return reading;
}

/** Which number a photo pin is filling. The other number in the same photo is left alone. */
export type PlateField = 'model' | 'serial';

const PLATE_LABEL_WORD =
  /^(?:model|style|article|art|sku|item|ref|reference|cat|catalog|catalogue|product|part|mod|serial|sn|s\/n|imei)$/i;

/**
 * The number that belongs in one field after a photo taken for that field.
 *
 * A labelled model stays a model and a labelled serial stays a serial, even when the photo shows both.
 * A photo that is only one code goes into the field the pin was on, because that focus is what the number is.
 */
export function numberForPlate(rawText: string, field: PlateField): string | undefined {
  const text = rejoinSplits(rawText);
  if (text === '') return undefined;
  const reading = parseLabelText(text);
  const statedModel = findModel(text);
  const statedSerial = findSerial(text);
  const lone = solePlateCode(text);

  if (lone) {
    if (field === 'model') {
      if (!statedModel && statedSerial && samePlate(lone, statedSerial)) return undefined;
      return (statedModel ?? lone).toUpperCase();
    }
    if (!statedSerial && statedModel && samePlate(lone, statedModel)) return undefined;
    return (statedSerial ?? lone).toUpperCase();
  }

  if (field === 'model') return reading.modelNumber;
  return statedSerial;
}

function samePlate(left: string, right: string): boolean {
  return left.toUpperCase() === right.toUpperCase();
}

/** One code, with only its own label word beside it. Any other word means the photo is a wider label. */
function solePlateCode(text: string): string | undefined {
  const codes: string[] = [];
  for (const line of linesOf(text)) {
    for (const word of line.split(' ')) {
      const token = edgeTrim(word);
      if (token === '' || PLATE_LABEL_WORD.test(token)) continue;
      if (codeScore(word) >= 3 || /^\d{8,16}$/.test(token)) {
        const upper = token.toUpperCase();
        if (!codes.includes(upper)) codes.push(upper);
        continue;
      }
      return undefined;
    }
  }
  return codes.length === 1 ? codes[0] : undefined;
}

/** The most codes offered for a person to place by hand. More than this is noise, not help. */
const MAX_CODE_CHIPS = 6;

const flat = (value: string): string => value.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Codes printed on the label that no field holds yet, for the person to place with a tap. The parser only fills a
 * field when a keyword or a shape makes it sure. A code it was not sure about is not thrown away: it is offered, so
 * a label with an unusual layout can still be finished in two taps instead of by retyping. A code already in the
 * form (`taken`: model, serial, barcode, spec values) is not offered again, and plain digit runs are left to the
 * barcode.
 */
export function labelCodeCandidates(rawText: string, taken: readonly string[]): string[] {
  const text = rejoinSplits(rawText);
  if (text === '') return [];
  const have = new Set(taken.map(flat).filter((value) => value !== ''));
  const offered: string[] = [];
  for (const line of linesOf(text)) {
    for (const word of line.split(' ')) {
      const token = edgeTrim(word);
      if (token === '' || /^\d+$/.test(token) || MARKETPLACE_CODE.test(token) || !isCodeToken(word)) continue;
      const key = flat(token);
      if (have.has(key)) continue;
      have.add(key);
      offered.push(upper(token));
    }
  }
  return offered.slice(0, MAX_CODE_CHIPS);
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

/** Words too common in product titles to show two titles are about the same product. */
const COMMON_WORDS = new Set(['the', 'and', 'for', 'with', 'men', 'mens', 'women', 'womens', 'unisex', 'kids', 'new', 'size', 'usa', 'made']);

function lettersAndDigits(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * False when a listing has nothing in common with a label that named the product: no shared word in the name or
 * brand, and not the label's model number either. A catalog hit for the wrong product (a barcode misread, a stale
 * listing, a page that is not the product) then cannot replace what the label says. A label with no name or brand
 * to compare, only a number, has nothing to contradict, so the listing stands.
 */
export function listingAgreesWithLabel(
  reading: LabelReading | undefined,
  listing: { title?: string; brand?: string; model?: string }
): boolean {
  if (!reading) return true;
  const own = new Set(
    words([reading.name, reading.brand, ...reading.brandCandidates].filter(Boolean).join(' ')).filter(
      (word) => word.length >= 3 && !COMMON_WORDS.has(word)
    )
  );
  if (own.size === 0) return true;

  const labelModel = lettersAndDigits(reading.modelNumber ?? '');
  const listedModel = lettersAndDigits(listing.model ?? '');
  const joined = [listing.title, listing.brand, listing.model].filter(Boolean).join(' ');
  if (labelModel.length >= 4) {
    if (lettersAndDigits(joined).includes(labelModel)) return true;
    if (listedModel.length >= 4 && (labelModel.includes(listedModel) || listedModel.includes(labelModel))) return true;
  }
  return words(joined).some((word) => own.has(word));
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
