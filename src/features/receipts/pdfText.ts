import { inflateSync, unzlibSync } from 'fflate';

const MAX_PIECES = 800;

/**
 * Words stored in a PDF. Page text is often inside a FlateDecode stream, so those streams are inflated
 * before the text operators are read. A page that is only a photo has no text operators and returns
 * nothing, so the receipt screen can read the picture. A handful of stray letters is not a receipt.
 * This never throws.
 */
export function textFromPdf(bytes: Uint8Array): string {
  if (bytes.length < 5 || latin1(bytes.subarray(0, 5)) !== '%PDF-') return '';

  const raw = latin1(bytes);
  const pieces: string[] = [];
  const hidden: [number, number][] = [];
  let cursor = 0;
  while (pieces.length < MAX_PIECES) {
    const span = nextStream(raw, cursor);
    if (!span) break;
    cursor = span.keywordAt + 6;
    const chunk = streamBytes(bytes, raw, span.keywordAt, span.lookbehind);
    if (!chunk) continue;
    hidden.push([span.keywordAt, chunk.dataEnd]);
    if (isImageStream(span.lookbehind) || hasNonFlateFilter(span.lookbehind)) continue;
    const text = span.lookbehind.includes('/FlateDecode') ? inflatedText(chunk.bytes) : latin1(chunk.bytes);
    if (text && hasTextOperator(text)) collectShownText(text, pieces);
  }
  collectShownText(outsideStreams(raw, hidden), pieces);

  const joined = pieces.join('\n');
  const letters = joined.replace(/[^A-Za-z]/g, '').length;
  return letters >= 8 ? joined : '';
}

/** The first JPEG painted on a page, when the invoice is a picture rather than text. */
export function jpegFromPdf(bytes: Uint8Array): Uint8Array | undefined {
  if (bytes.length < 5 || latin1(bytes.subarray(0, 5)) !== '%PDF-') return undefined;
  const raw = latin1(bytes);
  let cursor = 0;
  while (cursor < raw.length) {
    const span = nextStream(raw, cursor);
    if (!span) return undefined;
    cursor = span.keywordAt + 6;
    if (!span.lookbehind.includes('/DCTDecode')) continue;
    const chunk = streamBytes(bytes, raw, span.keywordAt, span.lookbehind);
    const image = chunk?.bytes;
    if (image && image.length > 4 && image[0] === 0xff && image[1] === 0xd8) return image;
  }
  return undefined;
}

function latin1(bytes: Uint8Array): string {
  // Hermes rejects a spread of the whole file. 4,096 characters at a time stays under that limit.
  const parts: string[] = [];
  const step = 0x1000;
  for (let index = 0; index < bytes.length; index += step) {
    parts.push(String.fromCharCode.apply(null, Array.from(bytes.subarray(index, index + step))));
  }
  return parts.join('');
}

function hasTextOperator(text: string): boolean {
  return text.includes(' Tj') || text.includes(' TJ') || text.includes(')Tj') || text.includes('>Tj');
}

function isImageStream(lookbehind: string): boolean {
  return /\/Subtype\s*\/Image/.test(lookbehind) || lookbehind.includes('/DCTDecode') || lookbehind.includes('/JPXDecode');
}

function hasNonFlateFilter(lookbehind: string): boolean {
  return /\/Filter\b/.test(lookbehind) && !lookbehind.includes('/FlateDecode');
}

function inflatedText(chunk: Uint8Array): string | undefined {
  const plain = inflateChunk(chunk);
  if (!plain || plain.length === 0 || plain.length >= 1_500_000) return undefined;
  return latin1(plain);
}

interface StreamSpan {
  keywordAt: number;
  lookbehind: string;
}

function nextStream(raw: string, from: number): StreamSpan | undefined {
  let index = from;
  while (index < raw.length) {
    const found = raw.indexOf('stream', index);
    if (found < 0) return undefined;
    if (raw.slice(found - 3, found) !== 'end') {
      return { keywordAt: found, lookbehind: raw.slice(Math.max(0, found - 800), found) };
    }
    index = found + 6;
  }
  return undefined;
}

/** The file with every stream body removed, so a photo's bytes are not read as text. */
function outsideStreams(raw: string, hidden: [number, number][]): string {
  let out = '';
  let cursor = 0;
  for (const [start, end] of hidden) {
    const from = Math.max(cursor, start);
    const to = Math.min(raw.length, Math.max(from, end));
    out += raw.slice(cursor, from);
    cursor = to;
  }
  return out + raw.slice(cursor);
}

function streamBytes(
  bytes: Uint8Array,
  raw: string,
  streamAt: number,
  lookbehind: string
): { bytes: Uint8Array; dataEnd: number } | undefined {
  let start = streamAt + 'stream'.length;
  if (raw.charCodeAt(start) === 13) start += 1;
  if (raw.charCodeAt(start) === 10) start += 1;
  const lengths = [...lookbehind.matchAll(/\/Length\s+(\d+)(?!\s+\d+\s+R)\b/g)];
  const length = lengths.at(-1);
  if (length) {
    const size = Number(length[1]);
    if (size > 0 && start + size <= bytes.length) return { bytes: bytes.subarray(start, start + size), dataEnd: start + size };
  }
  const end = raw.indexOf('endstream', start);
  if (end < 0) return undefined;
  let dataEnd = end;
  if (raw.charCodeAt(dataEnd - 1) === 10) dataEnd -= 1;
  if (raw.charCodeAt(dataEnd - 1) === 13) dataEnd -= 1;
  if (dataEnd <= start) return undefined;
  return { bytes: bytes.subarray(start, dataEnd), dataEnd };
}

function inflateChunk(chunk: Uint8Array): Uint8Array | undefined {
  try {
    return unzlibSync(chunk);
  } catch {
    try {
      return inflateSync(chunk);
    } catch {
      return undefined;
    }
  }
}

function pushPiece(pieces: string[], value: string): void {
  if (pieces.length >= MAX_PIECES) return;
  const text = value.replace(/\0/g, '').replace(/[ \t]+/g, ' ').trim();
  // A price can be only digits. A model can be a short code. A lone letter is not a line.
  if (text.length < 2) return;
  if (!/[A-Za-z]{2}/.test(text) && !/\d/.test(text)) return;
  pieces.push(text);
}

const PDF_NUM = String.raw`-?(?:\d+(?:\.\d+)?|\.\d+)`;

const SHOWN = new RegExp(
  [
    String.raw`\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")`,
    String.raw`<([0-9A-Fa-f\s]{2,})>\s*(?:Tj|'|")`,
    String.raw`\[([\s\S]{0,8000}?)\]\s*TJ`,
    'T\\*',
    String.raw`(${PDF_NUM})\s+(${PDF_NUM})\s+Td\b`,
    String.raw`(${PDF_NUM})\s+(${PDF_NUM})\s+TD\b`,
    String.raw`(${PDF_NUM})\s+(${PDF_NUM})\s+(${PDF_NUM})\s+(${PDF_NUM})\s+(${PDF_NUM})\s+(${PDF_NUM})\s+Tm\b`,
  ].join('|'),
  'g'
);

function looksLikeCode(value: string): boolean {
  return /^[A-Z0-9][A-Z0-9./-]{1,24}$/i.test(value) && /\d/.test(value) && /[A-Za-z]/.test(value);
}

/** Glyphs painted one at a time stay one word. A new sentence starts a new line. */
function joinsPrevious(line: string, text: string): boolean {
  if (line === '' || text === '') return true;
  if (text.startsWith(' ') || line.endsWith(' ') || line.endsWith('-')) return true;
  if (text.length <= 3 || line.length <= 3) return true;
  const tail = line.trim().split(/\s+/).at(-1) ?? '';
  return looksLikeCode(text) && (looksLikeCode(tail) || tail.length <= 3);
}

/**
 * A space belongs between two words, including a short label and its amount (`VAT` then `12.55`).
 * Letters and digits painted one at a time stay one word, and so does a price split around its dot.
 */
function needsSpace(line: string, text: string): boolean {
  if (line === '' || text === '') return false;
  if (text.startsWith(' ') || line.endsWith(' ') || line.endsWith('-')) return false;
  const left = line.trim().split(/\s+/).at(-1) ?? '';
  const right = text.trim();
  if (left === '' || right === '') return false;
  if (left.length <= 1 || right.length <= 1) return false;
  if (/^[\d.,$£€]+$/.test(left) && /^[\d.,$£€]+$/.test(right)) return false;
  if (left.length <= 3 && right.length <= 3 && looksLikeCode(`${left}${right}`)) return false;
  return true;
}

function arrayText(body: string): string {
  let out = '';
  const part = /\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]{2,})>|(-?\d+(?:\.\d+)?)/g;
  for (const match of body.matchAll(part)) {
    if (match[1] !== undefined) out += decodePdfLiteral(match[1]);
    else if (match[2] !== undefined) out += decodePdfHex(match[2]);
    else if (Number(match[3]) <= -180 && out !== '' && !out.endsWith(' ')) out += ' ';
  }
  return out;
}

/**
 * Strings a page draws, put back into lines. A receipt often paints one letter at a time, and a price or a
 * model code is lost if those letters are thrown away. A move down the page starts the next line. A label and
 * its amount usually share a baseline, so a new text position on that baseline stays on the same line.
 */
function collectShownText(raw: string, pieces: string[]): void {
  let line = '';
  let cursor = 0;
  let breakBefore = false;
  let cursorY: number | undefined;
  const commit = () => {
    pushPiece(pieces, line);
    line = '';
  };
  const append = (text: string) => {
    if (breakBefore && line !== '') commit();
    breakBefore = false;
    if (needsSpace(line, text)) line += ' ';
    line += text;
  };

  for (const match of raw.matchAll(SHOWN)) {
    if (pieces.length >= MAX_PIECES) return;
    const at = match.index ?? 0;
    const between = raw.slice(cursor, at);
    cursor = at + match[0].length;
    const drawn = match[1] !== undefined ? decodePdfLiteral(match[1]) : match[2] !== undefined ? decodePdfHex(match[2]) : match[3] !== undefined ? arrayText(match[3]) : undefined;
    const dy = match[5] ?? match[7];
    const movedDown = dy !== undefined && Math.abs(Number(dy)) >= 1;
    if (drawn === undefined) {
      if (match[0] === 'T*' || movedDown) {
        breakBefore = true;
        cursorY = undefined;
      } else if (match[13] !== undefined) {
        const y = Number(match[13]);
        if (cursorY !== undefined && Math.abs(y - cursorY) >= 1) breakBefore = true;
        cursorY = y;
      }
      continue;
    }
    if (match[0].endsWith("'") || (/\n/.test(between) && !joinsPrevious(line, drawn))) breakBefore = true;
    append(drawn);
  }
  commit();
}

function decodePdfHex(value: string): string {
  const digits = value.replace(/\s+/g, '');
  if (digits.length < 2 || digits.length % 2 !== 0) return '';
  let out = '';
  for (let index = 0; index < digits.length; index += 2) {
    out += String.fromCharCode(Number.parseInt(digits.slice(index, index + 2), 16));
  }
  return out;
}

function decodePdfLiteral(value: string): string {
  let out = '';
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char !== '\\') {
      out += char;
      continue;
    }
    const next = value[index + 1] ?? '';
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (/[0-7]/.test(next)) {
      const octal = value.slice(index + 1, index + 4).match(/^[0-7]{1,3}/)?.[0] ?? '';
      out += String.fromCharCode(Number.parseInt(octal, 8));
      index += octal.length - 1;
    }
    index += 1;
  }
  return out;
}
