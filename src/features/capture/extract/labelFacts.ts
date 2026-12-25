import { findImei, findMac, normalizeImei, normalizeVin } from '@/lib/identifiers';

/**
 * The details a product label prints beyond its name and codes: an IMEI, a size, a colour, a power rating, a
 * manufacture date. Each is read only from a keyword (`Colour:`) or a shape no other text takes (a 15-digit number
 * that passes the IMEI check, `220-240V~ 50Hz`), and is written under the same name the category's own fields use, so
 * a scan fills the form's IMEI, Size or Voltage box. A fact that cannot be read cleanly is left out, never guessed.
 */
export interface LabelFact {
  key: string;
  value: string;
}

function linesOf(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .trim();
}

/** Where a label's value ends and the next cell's keyword begins, when a row was joined onto one line. */
const NEXT_KEYWORD = /\b(?:size|style|model|sku|upc|ean|gtin|qty|quantity|lot|batch|serial|s\/n|imei|mfg|mfd|made|weight|price|colou?r)\b/i;

// ---- IMEI --------------------------------------------------------------------------------------------------------

const IMEI_LABEL = /\bIMEI(?:\s*\/\s*MEID)?\s*([12])?\s*[:#.\-]?\s*((?:\d[ \t-]?){14}\d)(?![ \t-]?\d)/gi;
const IMEI_ALONE = /\bIMEI(?:\s*\/\s*MEID)?\s*([12])?\s*[:#.\-]?\s*$/i;
const DIGIT_RUN = /^((?:\d[ \t-]?){14}\d)(?![ \t-]?\d)/;

/**
 * The IMEIs on a label, first one as `IMEI` and a second as `IMEI 2`. A labelled number is kept even when it fails
 * its check digit (the form says so, and the person can compare it with the label); a number with no label is kept
 * only when it passes, because 15 digits that pass the check are almost certainly an IMEI.
 */
function imeiFacts(text: string): LabelFact[] {
  const found: { slot?: string; digits: string }[] = [];
  const add = (digits: string, slot?: string) => {
    const clean = normalizeImei(digits);
    if (clean.length === 15 && !found.some((entry) => entry.digits === clean)) found.push({ digits: clean, ...(slot ? { slot } : {}) });
  };
  const lines = linesOf(text);
  lines.forEach((line, index) => {
    for (const match of line.matchAll(IMEI_LABEL)) add(match[2] ?? '', match[1]);
    const alone = IMEI_ALONE.exec(line);
    if (alone) {
      const below = DIGIT_RUN.exec(lines[index + 1] ?? '');
      if (below) add(below[1] ?? '', alone[1]);
    }
  });
  const loose = findImei(text);
  if (loose) add(loose);

  const facts: LabelFact[] = [];
  for (const entry of found) {
    const key = entry.slot === '2' || (facts.length > 0 && entry.slot !== '1') ? 'IMEI 2' : 'IMEI';
    if (!facts.some((fact) => fact.key === key)) facts.push({ key, value: entry.digits });
  }
  return facts;
}

// ---- VIN ---------------------------------------------------------------------------------------------------------

function vinFact(text: string): LabelFact | undefined {
  for (const line of linesOf(text)) {
    const raw = /\bVIN\b\s*[:#.\-]?\s*([A-Z0-9]{17})\b/i.exec(line)?.[1];
    const vin = raw ? normalizeVin(raw) : '';
    if (vin) return { key: 'VIN', value: vin };
  }
  return undefined;
}

// ---- Size --------------------------------------------------------------------------------------------------------

const REGIONAL_SIZE = /\b(US|UK|EUR?|AU|CM|JP|MX)\s*[:.]?\s*(\d{1,2}(?:\.\d)?)(?!\d)/gi;
const LETTER_SIZE =
  /\bsize\s*[:#\-]\s*(XXS|XS|S|M|L|XL|XXL|XXXL|2XL|3XL|\d{1,3}(?:\.\d)?(?:\s?(?:ml|oz|fl\.?\s?oz|cm|mm|kg|g|l))?)(?![A-Za-z0-9])/i;

/** The range a size number can sensibly be in for each system, so `AU 4710` or `US 2026` is never taken for a size. */
const SIZE_RANGE: Record<string, [number, number]> = {
  US: [1, 20],
  UK: [1, 20],
  EU: [15, 56],
  EUR: [15, 56],
  AU: [1, 20],
  CM: [14, 34],
  JP: [14, 34],
  MX: [14, 34],
};

function sizeFact(text: string): LabelFact | undefined {
  for (const line of linesOf(text)) {
    const pairs: string[] = [];
    for (const match of line.matchAll(REGIONAL_SIZE)) {
      const system = (match[1] ?? '').toUpperCase();
      const number = Number(match[2]);
      const [low, high] = SIZE_RANGE[system] ?? [0, 0];
      if (number < low || number > high) continue;
      pairs.push(`${system === 'EU' ? 'EUR' : system} ${match[2]}`);
    }
    // One pair needs the word "size" beside it; two or more pairs are a size chart on their own.
    if (pairs.length >= 2 || (pairs.length === 1 && /\bsize\b/i.test(line))) return { key: 'Size', value: pairs.join(' / ') };
  }
  for (const line of linesOf(text)) {
    const stated = LETTER_SIZE.exec(line)?.[1];
    if (stated) return { key: 'Size', value: /^[A-Za-z0-9]{1,3}$/.test(stated) && /[A-Za-z]/.test(stated) ? stated.toUpperCase() : stated };
  }
  return undefined;
}

// ---- Colour ------------------------------------------------------------------------------------------------------

function colourFact(text: string): LabelFact | undefined {
  for (const line of linesOf(text)) {
    const after = /\b(?:colou?r(?:way)?|clr)\s*[:#\-]\s*(.+)$/i.exec(line)?.[1];
    if (!after) continue;
    const cut = after.split(NEXT_KEYWORD)[0] ?? after;
    const value = cut.replace(/[^A-Za-z /&'-]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = value.split(' ').filter((word) => word !== '');
    if (value.length >= 3 && value.length <= 32 && words.length <= 4) return { key: 'Colour', value: titleCase(value) };
  }
  return undefined;
}

// ---- Electrical rating -------------------------------------------------------------------------------------------

const RATING_CONTEXT = /\b(?:hz|input|rated|rating|ac|volts?|watts?|power)\b|~/i;
const VOLTAGE = /(?<![A-Za-z0-9.])(\d{2,3}(?:\s?V?\s?[-–~]\s?\d{2,3})?)\s?V(?:\s?(?:AC|DC))?(?![A-Za-z0-9])/g;
/** The first group catches the low end of a range such as 1850-2200W, which is not one rating. */
const POWER = /(?<![A-Za-z0-9.,])(\d[\d.,]*\s?(?:[kK]?W)?\s?[-–~]\s?)?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?([kK]?W)(?![A-Za-z0-9])/g;

/** The plate's lines without what the item gives out: a charger's "Output: 20V 65W" is not what it runs on. */
function inputLines(text: string): string[] {
  const all = linesOf(text);
  return all
    .filter((_, index) => !/^(?:rated\s+)?output\s*:?$/i.test(all[index - 1] ?? ''))
    .map((line) => line.replace(/\boutput\b.*?(?=\binput\b|$)/gi, ' ').trim());
}

/** The only value stated. Two different ones cannot both be the rating, so neither is used. */
function onlyOne(values: readonly string[]): string | undefined {
  return new Set(values).size === 1 ? values[0] : undefined;
}

function voltageFact(text: string): LabelFact | undefined {
  const found: string[] = [];
  for (const line of inputLines(text)) {
    if (!RATING_CONTEXT.test(line)) continue;
    for (const match of line.matchAll(VOLTAGE)) {
      const range = (match[1] ?? '').replace(/[\sV]/g, '').replace(/[–~]/g, '-');
      // Mains voltages only: a "12V" or "5V" is a charger's output, and the rating plate's input is what is wanted.
      if (range.split('-').every((part) => Number(part) >= 100 && Number(part) <= 480)) found.push(`${range} V`);
    }
  }
  const value = onlyOne(found);
  return value ? { key: 'Voltage', value } : undefined;
}

function powerFact(text: string): LabelFact | undefined {
  const found: string[] = [];
  for (const line of inputLines(text)) {
    // A figure on a line of its own is the rating cell of a plate that was read cell by cell.
    if (!RATING_CONTEXT.test(line) && !/^[\d.,]+\s?[kK]?W$/.test(line)) continue;
    for (const [, low, amount = '', unit = ''] of line.matchAll(POWER)) {
      if (low) return undefined;
      const watts = Number(amount.replace(/,/g, '')) * (/k/i.test(unit) ? 1000 : 1);
      if (watts >= 10 && watts < 100_000) found.push(String(Math.round(watts * 10) / 10));
    }
  }
  const value = onlyOne(found);
  return value ? { key: 'Power (W)', value } : undefined;
}
// ---- Manufacture date --------------------------------------------------------------------------------------------

const MONTHS = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const MANUFACTURED = new RegExp(
  String.raw`\b(?:mfd?\.?|mfg\.?|dom|manufactured|manufacture\s+date|date\s+of\s+manufacture|production\s+date|prod\.?\s*date)\s*(?:date)?\s*[:#.\-]?\s*` +
    String.raw`(\d{4}[-/.]\d{1,2}(?:[-/.]\d{1,2})?|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[-/.]\d{4}|${MONTHS}\.?\s*\d{4}|\d{4}\s*${MONTHS})`,
  'i'
);

function manufactureFact(text: string): LabelFact | undefined {
  for (const line of linesOf(text)) {
    const date = MANUFACTURED.exec(line)?.[1];
    if (date) return { key: 'Manufacture date', value: date.trim() };
  }
  return undefined;
}

// ---- Storage and memory ------------------------------------------------------------------------------------------

const CAPACITY = /\b(\d{1,4})\s?(GB|TB)\b/gi;

function storageFacts(text: string): LabelFact[] {
  const facts: LabelFact[] = [];
  for (const line of linesOf(text)) {
    // A keyword belongs to one number: in "16GB RAM 512GB SSD" the RAM is the 16GB's, so it is not the 512GB's too.
    let claimedUpTo = 0;
    for (const match of line.matchAll(CAPACITY)) {
      const amount = Number(match[1]);
      const unit = (match[2] ?? '').toUpperCase();
      const value = `${amount} ${unit}`;
      const start = match.index ?? 0;
      const before = /\b(?:ram|memory|ddr\d?)\s*[:\-]?\s*$/i.exec(line.slice(0, start));
      const after = /^\s*(?:unified\s+)?(?:ram|memory|ddr\d?)\b/i.exec(line.slice(start + match[0].length));
      // A number is memory when RAM or memory is right beside it ("8GB RAM", "RAM: 8GB"). Otherwise 32 GB or more is
      // storage, and anything smaller is left alone.
      const memory = Boolean(after) || (before !== null && before.index >= claimedUpTo);
      if (after) claimedUpTo = start + match[0].length + after[0].length;
      if (memory) {
        if (!facts.some((fact) => fact.key === 'Memory')) facts.push({ key: 'Memory', value });
      } else if ((unit === 'TB' || amount >= 32) && !facts.some((fact) => fact.key === 'Storage')) {
        facts.push({ key: 'Storage', value });
      }
    }
  }
  return facts;
}

// ---- MAC ---------------------------------------------------------------------------------------------------------

function macFact(text: string): LabelFact | undefined {
  const mac = findMac(text);
  return mac ? { key: 'MAC address', value: mac } : undefined;
}

/** Every fact the label states, in a steady order. */
export function findLabelFacts(text: string): LabelFact[] {
  if (text.trim() === '') return [];
  const facts: LabelFact[] = [...imeiFacts(text)];
  for (const fact of [vinFact(text), macFact(text), sizeFact(text), colourFact(text), voltageFact(text), powerFact(text), manufactureFact(text)]) {
    if (fact) facts.push(fact);
  }
  facts.push(...storageFacts(text));
  return facts;
}
