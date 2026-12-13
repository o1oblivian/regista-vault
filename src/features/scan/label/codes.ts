/**
 * Style, model, batch and serial numbers on a printed label: how likely a token is to be a real code, and which code on the label is the one wanted.
 */

import { findModel } from '@/features/capture/extract/parseDocumentText';
import { isValidGtin } from '@/lib/identifiers';

import { edgeTrim, hasDigit, linesOf, rejoinSplits, upper } from './lines';

/** A purchase order, as printed (`PO#4700637748`) or as a reader often returns it (`PO84700637748`). */
const PO_NUMBER = /\bP\.?\s?[O0]\.?\s*(#?)\s*[:.-]?\s*(\d{6,14})\b/i;

const LOT_NUMBER = /\b(?:lot|batch)\s*(?:no\.?|number|num|#)?\s*[:#.-]?\s*([A-Z0-9][A-Z0-9-]{3,19})\b/i;

const MODEL_LABEL =
  /\b(?:model|style|article|art\.?|sku|item|ref|reference|cat\.?|catalog(?:ue)?|product|part|mod\.?)\s*(?:no\.?|number|num|#|code|id|name)?\s*[:#.-]\s*([A-Z0-9][A-Z0-9\-/.]{2,24})\b/i;

/** A rating or a measure (`220-240V`, `500ML`, `45W`) is not a model number. */
const MEASURE = /^\d+(?:-\d+)?[A-Z]{1,3}$/i;

/**
 * A rating written as a range or with a prefix: `50/60Hz`, `100-240VAC`, `AC220-240V`, `12V`. Only real units end it,
 * so a model such as `12-345-6789AB` is not caught.
 */
const RATING =
  /^(?:AC|DC)?\d+(?:[.,]\d+)?(?:[-/]\d+(?:[.,]\d+)?)*(?:V(?:AC|DC)?|A|MA|W|KW|VA|HZ|KHZ|MHZ|GHZ|K|F|C|L|ML|KG|G|MM|CM|M|AH|MAH|BAR|PSI|KPA|RPM)~?$/i;

/** A supplier or file number from a regulatory mark: the RCM `E247021` or `N12345`, a UL file `E123456`. */
const REGULATORY_NUMBER = /^[EN]\d{5,7}$/i;

/** A standard the product complies with: `ICES-003`, `NMB-003`, `EN60950-1`, `UL60950-1`, `IEC62368`, `AS/NZS`. */
const STANDARD_TOKEN = /^(?:ICES|NMB|IEC|ISO|ANSI|CSA|SANS|JIS|TIS)[-/]?\d|^(?:EN|UL|BS|DIN|AS|NZS)[-/]?\d{4,}/i;

/** A line about an approval or a certificate. Whatever code-shaped word is on it is the approval's, not a model. */
const REGULATORY_LINE =
  /\b(?:FCC|CMIIT|TELEC|ANATEL|IMDA|SIRIM|RCM|C-?TICK|CAN\s+ICES)\b|\bUL\s*(?:file|listed)\b|\bIC\s*(?:ID\s*)?[:#]|\bIC\s+ID\b/i;

const PO_TOKEN = /^P\.?O\.?#?\d+$/i;

/** How much a bare token looks like a style or model code. Zero means it does not. */
function codeScore(raw: string): number {
  const token = edgeTrim(raw);
  if (token.length < 5 || token.length > 20) return 0;
  if (!/^[A-Za-z0-9][A-Za-z0-9\-/]*[A-Za-z0-9]$/.test(token)) return 0;
  const digits = (token.match(/\d/g) ?? []).length;
  const letters = (token.match(/[A-Za-z]/g) ?? []).length;
  if (digits < 3 || letters < 1) return 0;
  if (MEASURE.test(token) || RATING.test(token) || PO_TOKEN.test(token)) return 0;
  if (REGULATORY_NUMBER.test(token) || STANDARD_TOKEN.test(token)) return 0;
  let score = 1;
  if (/[A-Za-z0-9]-[A-Za-z0-9]/.test(token)) score += 2;
  if (/^[A-Za-z]/.test(token)) score += 1;
  if (digits >= 4) score += 1;
  if (token.length >= 7) score += 1;
  // The classic model shape: a few letters, then the number, then maybe a suffix (`BES870`, `DHP486Z`).
  if (/^[A-Za-z]{2,5}\d{3,}[A-Za-z]{0,4}$/.test(token)) score += 1;
  return score;
}

export function isCodeToken(token: string): boolean {
  const bare = edgeTrim(token);
  return codeScore(token) >= 3 || PO_TOKEN.test(bare) || /^\d{8,14}$/.test(bare);
}

/** The style number: a labelled one if the label has it, otherwise the best code-shaped word. */
export function findStyle(text: string, exclude: readonly string[]): string | undefined {
  const stated = findModel(text);
  if (stated) return stated;
  for (const line of linesOf(text)) {
    const labelled = MODEL_LABEL.exec(line)?.[1];
    if (labelled && hasDigit(labelled)) return upper(edgeTrim(labelled));
  }
  const taken = new Set(exclude.map((value) => value.toUpperCase()));
  let best: { token: string; score: number } | undefined;
  for (const line of linesOf(text)) {
    // `FCC ID: 2AB12-XYZ123` and `IC: 649E-SMG991B` look like models and are not. Only a `Model:` label can say so.
    if (REGULATORY_LINE.test(line)) continue;
    for (const word of line.split(' ')) {
      const score = codeScore(word);
      const token = edgeTrim(word);
      if (score < 3 || taken.has(token.toUpperCase())) continue;
      if (!best || score > best.score) best = { token, score };
    }
  }
  return best ? upper(best.token) : undefined;
}

export function findBatch(text: string): string | undefined {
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

/** An Amazon warehouse or product code: `X0018ZC68F`, `B07XJ8C8F5`. The title is printed right beside it. */
export const MARKETPLACE_CODE = /^(?:X00|B0)[A-Z0-9]{7,8}$/;

/** True for a line that is a code and nothing else, or that carries one of the label's own numbers. */
export function isCodeLine(line: string, numbers: readonly string[]): boolean {
  const upperLine = line.toUpperCase();
  if (numbers.some((value) => value !== '' && upperLine.includes(value.toUpperCase()))) return true;
  const words = line.split(' ').filter((word) => word !== '');
  return words.length > 0 && words.every((word) => isCodeToken(word) || MARKETPLACE_CODE.test(edgeTrim(word)));
}

const PLATE_LABEL_WORD =
  /^(?:model|style|article|art|sku|item|ref|reference|cat|catalog|catalogue|product|part|mod|serial|sn|s\/n|imei)$/i;

/** One code, with only its own label word beside it. Any other word means the photo is a wider label. */
export function solePlateCode(text: string): string | undefined {
  const codes: string[] = [];
  for (const line of linesOf(text)) {
    for (const word of line.split(' ')) {
      const token = edgeTrim(word);
      if (token === '' || PLATE_LABEL_WORD.test(token)) continue;
      // The digits printed under a barcode are the product's number. They are not this unit's model or serial.
      if (/^\d{8,14}$/.test(token) && isValidGtin(token)) continue;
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
