/**
 * Text that arrived inside HTML or JSON built from HTML: store pages, catalog feeds and meta tags send `&amp;`,
 * `&ndash;` and `&#39;` as written, and none of that belongs on screen.
 */

const BASIC: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const PUNCTUATION: Record<string, string> = {
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  prime: '′',
  Prime: '″',
  trade: '™',
  reg: '®',
  copy: '©',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
  middot: '·',
  bull: '•',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  sect: '§',
  para: '¶',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  micro: 'µ',
  ordm: 'º',
  ordf: 'ª',
  shy: '',
  zwj: '',
  zwnj: '',
};

const ACCENTED: Record<string, string> = {
  agrave: 'à',
  aacute: 'á',
  acirc: 'â',
  atilde: 'ã',
  auml: 'ä',
  aring: 'å',
  aelig: 'æ',
  ccedil: 'ç',
  egrave: 'è',
  eacute: 'é',
  ecirc: 'ê',
  euml: 'ë',
  igrave: 'ì',
  iacute: 'í',
  icirc: 'î',
  iuml: 'ï',
  ntilde: 'ñ',
  ograve: 'ò',
  oacute: 'ó',
  ocirc: 'ô',
  otilde: 'õ',
  ouml: 'ö',
  oslash: 'ø',
  ugrave: 'ù',
  uacute: 'ú',
  ucirc: 'û',
  uuml: 'ü',
  yacute: 'ý',
  yuml: 'ÿ',
};

const NAMED: Record<string, string> = { ...PUNCTUATION, szlig: 'ß', AElig: 'Æ', ...ACCENTED };
for (const [name, letter] of Object.entries(ACCENTED)) {
  NAMED[name.charAt(0).toUpperCase() + name.slice(1)] = letter.toUpperCase();
}

const ENTITY = /&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,9});/gi;
const MAX_PASSES = 3;

function codePoint(value: number): string | undefined {
  if (!Number.isInteger(value) || value <= 0 || value > 0x10ffff) return undefined;
  if (value >= 0xd800 && value <= 0xdfff) return undefined;
  if (value < 32 && value !== 9 && value !== 10 && value !== 13) return undefined;
  if (value === 0xa0) return ' ';
  return String.fromCodePoint(value);
}

function decodeOne(whole: string, body: string): string {
  if (body.startsWith('#')) {
    const hex = body.charAt(1).toLowerCase() === 'x';
    const decoded = codePoint(Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10));
    return decoded ?? whole;
  }
  return own(NAMED, body) ?? own(BASIC, body.toLowerCase()) ?? whole;
}

/** A table entry, never something inherited from `Object` (`&toString;` is not a reference). */
function own(table: Record<string, string>, key: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/**
 * Turns named and numeric character references into the characters they stand for. A reference that is not
 * recognised is left as it was, so "AT&T;" and "R&D" are untouched. A value escaped twice (`&amp;ndash;`) is
 * decoded fully.
 */
export function decodeEntities(value: string): string {
  let text = value;
  for (let pass = 0; pass < MAX_PASSES && text.includes('&'); pass += 1) {
    const next = text.replace(ENTITY, decodeOne);
    if (next === text) break;
    text = next;
  }
  return text;
}

const TAG = /<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi;

/**
 * Prose from a feed or a page, ready to show: entities decoded, markup removed, invisible characters dropped and
 * whitespace collapsed. Punctuation at the ends is left alone.
 */
export function cleanText(value: string): string {
  return decodeEntities(value)
    .replace(TAG, ' ')
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Text that is safe inside an HTML element or a double-quoted attribute. Null and undefined become empty. */
export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
