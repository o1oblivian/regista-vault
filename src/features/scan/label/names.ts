/**
 * Choosing the product name and the brand candidates from the lines of a label.
 */

import { tidy } from '@/features/catalog/online/textClean';

import { looksLikeStreetAddress, stripAddress } from './address';
import { MARKETPLACE_CODE, isCodeToken } from './codes';
import { edgeTrim, hasDigit } from './lines';

const MAX_CANDIDATES = 10;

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

/** A line of the label that reads like a name or a logo, with codes and trademark marks taken out. */
export function nameLike(line: string): string | undefined {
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

/** The country a marketplace label starts its title with: `AU GOTCOZY Air Heated Underblanket`. */
const MARKETPLACE_PREFIX = /^(?:AU|US|UK|CA|DE|FR|IT|ES|JP|IN|MX|AE|SA|SG|NL|SE|PL|TR|BR|EG)\s+(?=\S.*\s)/;

/** A rating or size printed on the line after the name (`275W`, `1.7L`, `500GB`), which belongs to it. */
const TRAILING_MEASURE = /^\d+(?:\.\d+)?\s?(?:W|kW|V|A|Ah|mAh|L|ml|mL|g|kg|mm|cm|m|GB|TB|Hz|in|inch|")$/i;

export interface NameLine {
  /** Position among every line of the label, so a neighbour can be found. */
  index: number;
  text: string;
}

/**
 * The product's own name. It is a short line in capitals, either printed right beside a code (a style number, a
 * serial, a barcode's text) or among the first lines of the label. Anything else is copy or a slogan, and a
 * label with no line like that has no name here: the form is then left for the person or a catalog to fill.
 */
export function pickName(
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

export function candidatesFrom(lines: readonly string[], name: string | undefined, text: string): string[] {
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
