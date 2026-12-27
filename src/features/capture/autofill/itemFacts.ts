/** The Step 5 details that a rating plate or a product page can state. */
export const FACT_KEYS = [
  'brand',
  'modelNumber',
  'serialNumber',
  'colour',
  'size',
  'screenSize',
  'compatibleWith',
  'capacity',
  'storage',
  'dimensions',
  'weight',
  'power',
  'voltage',
  'energyRating',
  'manufactureDate',
  'source',
] as const;

export type FactKey = (typeof FACT_KEYS)[number];

/** Only what was clearly stated. A detail that was missing, or stated two ways, is left out. */
export type ItemFacts = Partial<Record<FactKey, string>> & {
  /** Facts guessed from a listing's title or copy rather than stated as product data. Shown as hints to check. */
  inferred?: readonly FactKey[];
};

/** Letters and digits only, so "GS-B635PL" and "gs b635pl" compare as the same. */
export const flat = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The one value every reading agrees on, or undefined when there is none or they differ. */
export function agreed(values: readonly (string | undefined)[]): string | undefined {
  const found = values.filter((value): value is string => value !== undefined && value !== '');
  return new Set(found.map(flat)).size === 1 ? found[0] : undefined;
}

function toNumber(raw: string): number {
  return Number(/^\d{1,3}(?:,\d{3})+$/.test(raw) ? raw.replace(/,/g, '') : raw.replace(',', '.'));
}

const UNIT_CODES: Record<string, string> = { WTT: 'W', KWT: 'kW', VLT: 'V', LTR: 'L', MLT: 'ml', KGM: 'kg', GRM: 'g', LBR: 'lb' };

function power(value: string, unit: string): string | undefined {
  const match = /^(\d[\d.,]*)\s*(kw|w|watts?)?$/i.exec(value);
  const stated = match?.[2] ?? unit;
  if (!match || !/^(?:kw|w|watts?)$/i.test(stated)) return undefined;
  const watts = Math.round(toNumber(match[1] ?? '') * (/^kw$/i.test(stated) ? 1000 : 1));
  return watts >= 1 && watts <= 100_000 ? String(watts) : undefined;
}

function voltage(value: string): string | undefined {
  const match = /^(?:ac\s*)?(\d{1,3}(?:\.\d)?)(?:\s*v)?(?:\s*[-–~]\s*(\d{2,3}))?\s*(?:v(?:olts?)?)?\s*~?\s*(?:ac|dc)?(?:[\s,/]*50(?:\s*[/-]\s*60)?\s*hz)?$/i.exec(value);
  if (!match) return undefined;
  const parts = [match[1], match[2]].filter((part): part is string => part !== undefined);
  return parts.every((part) => Number(part) >= 1 && Number(part) <= 690) ? `${parts.join('-')} V` : undefined;
}

const CAPACITY_UNITS = 'litres?|liters?|ltrs?|l|ml|kg|kwh|mwh|wh|mah|ah|kw|kva|va|btu(?:\\/h)?|cu\\.?\\s*ft\\.?';
const PERIODIC_ENERGY_VALUE =
  /(?:kwh|mwh|wh)\s*\/\s*(?:year|yr|annum|a|pa|p\.?\s*a\.?)(?![a-z])|(?:kwh|mwh|wh)\s+(?:per|a)\s+(?:year|annum)(?![a-z])|(?:kwh|mwh|wh)\s+p\.?\s*a\.?(?![a-z])/i;
const CONSUMPTION_LABEL = /\b(?:consumption|usage|annual|yearly|per\s+year|per\s+annum|energy\s+label)\b/i;

function formatUnit(unit: string): string {
  const clean = unit.trim().toLowerCase().replace(/\./g, '');
  if (clean === 'kwh') return 'kWh';
  if (clean === 'mwh') return 'MWh';
  if (clean === 'wh') return 'Wh';
  if (clean === 'mah') return 'mAh';
  if (clean === 'ah') return 'Ah';
  if (clean === 'kw') return 'kW';
  if (clean === 'kva') return 'kVA';
  if (clean === 'va') return 'VA';
  if (clean === 'kg') return 'kg';
  if (clean === 'ml') return 'ml';
  if (/^l/i.test(clean)) return 'L';
  return unit.trim();
}

function capacity(value: string, unit: string): string | undefined {
  if (PERIODIC_ENERGY_VALUE.test(value) || PERIODIC_ENERGY_VALUE.test(unit)) return undefined;
  const match = new RegExp(`^(\\d[\\d.,]*)\\s*(${CAPACITY_UNITS})?$`, 'i').exec(value);
  const stated = (match?.[2] ?? unit).trim();
  if (!match || !new RegExp(`^(?:${CAPACITY_UNITS})$`, 'i').test(stated)) return undefined;
  const amount = toNumber(match[1] ?? '');
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  return `${amount} ${formatUnit(stated)}`;
}

function storage(value: string, unit: string): string | undefined {
  const match = /^(\d+(?:\.\d+)?)\s*(gb|tb|mb)?$/i.exec(value);
  const stated = (match?.[2] ?? unit).trim();
  if (!match || !/^(?:gb|tb|mb)$/i.test(stated)) return undefined;
  const amount = Number(match[1]);
  return Number.isFinite(amount) && amount > 0 ? `${amount} ${stated.toUpperCase()}` : undefined;
}

function weight(value: string, unit: string): string | undefined {
  const match = /^(\d[\d.,]*)\s*(kg|g|lbs?|pounds?)?$/i.exec(value);
  const stated = (match?.[2] ?? unit).trim();
  if (!match || !/^(?:kg|g|lbs?|pounds?)$/i.test(stated)) return undefined;
  const amount = toNumber(match[1] ?? '');
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  return `${amount} ${/^(?:lbs?|pounds?)$/i.test(stated) ? 'lb' : stated.toLowerCase()}`;
}

function dimensions(value: string, unit: string): string | undefined {
  const unitPattern = 'mm|cm|m|in|inch(?:es)?';
  const said = value.replace(/\s+/g, ' ').trim();
  const withTrailing = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(?:${unitPattern})?\\s*[x×*]\\s*(\\d+(?:\\.\\d+)?)\\s*(?:${unitPattern})?\\s*[x×*]\\s*(\\d+(?:\\.\\d+)?)\\s*(${unitPattern})$`, 'i').exec(said);
  const match = withTrailing ?? (unit ? new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*[x×*]\\s*(\\d+(?:\\.\\d+)?)\\s*[x×*]\\s*(\\d+(?:\\.\\d+)?)$`).exec(said) : null);
  if (!match) return undefined;
  const finalUnit = withTrailing?.[4] ?? unit.trim();
  if (!new RegExp(`^(?:${unitPattern})$`, 'i').test(finalUnit)) return undefined;
  const normalizedUnit = /^inches?$/i.test(finalUnit) ? 'in' : finalUnit.toLowerCase();
  return withTrailing
    ? `${withTrailing[1]} x ${withTrailing[2]} x ${withTrailing[3]} ${normalizedUnit}`
    : `${match[1]} x ${match[2]} x ${match[3]} ${normalizedUnit}`;
}

function energyRating(value: string): string | undefined {
  if (/^[A-G]\+{0,3}$/.test(value)) return value;
  const stars = /^(\d{1,2}(?:\.\d)?)\s*(?:-?\s*stars?)?$/i.exec(value)?.[1];
  return stars && Number(stars) > 0 && Number(stars) <= 10 ? `${Number(stars)} stars` : undefined;
}

function colour(value: string): string | undefined {
  const said = value.replace(/\s+/g, ' ').trim();
  if (said.length < 2 || said.length > 40 || !/\p{L}/u.test(said)) return undefined;
  if (/^(?:n\/?a|none|unknown|not specified|see (?:label|product|details)|various|multi(?:-?colou?r)?)$/i.test(said)) return undefined;
  return said;
}

/** A size or length as the page states it, such as "1 m", "15.6 cm" or "Medium". Never guessed from a title. */
function sizeValue(value: string, unit: string): string | undefined {
  const raw = value.replace(/\s+/g, ' ').trim();
  const said = /^[\d.,]+$/.test(raw) && unit.trim() !== '' ? `${raw.replace(/,$/, '')} ${unit.trim()}` : raw;
  if (said.length < 1 || said.length > 30 || !/[\p{L}\d]/u.test(said)) return undefined;
  if (/^(?:n\/?a|none|unknown|not specified|see (?:label|product|details))$/i.test(said)) return undefined;
  return said;
}

function compatibleWith(value: string): string | undefined {
  const said = value.replace(/\s+/g, ' ').replace(/^the\s+/i, '').trim();
  if (said.length < 2 || said.length > 90 || !/\p{L}/u.test(said)) return undefined;
  if (/^(?:n\/?a|none|unknown|not specified|see (?:label|product|details)|universal)$/i.test(said)) return undefined;
  return said;
}

/** A screen size is kept in inches with a straight quote, as in 6.9". */
function screenSize(value: string, unit: string): string | undefined {
  const said = value.replace(/\s+/g, ' ').trim();
  if (unit && !/^(?:in(?:ch(?:es)?)?\.?|"|”|″|'')$/i.test(unit.trim())) return undefined;
  const amount = /^(\d{1,3}(?:\.\d{1,2})?)\s*(?:"|”|″|''|in(?:ch(?:es)?)?\.?)?$/i.exec(said)?.[1];
  if (!amount) return undefined;
  const inches = Number(amount);
  return Number.isFinite(inches) && inches > 0 && inches <= 150 ? `${amount}"` : undefined;
}

/**
 * One row of a specification list, such as "Rated power" and "1.8 kW". The row's name must be about the whole
 * product: "Output power" or "Freezer capacity" is not. A range or a figure with no unit is not used.
 */
export function factFromSpec(name: string, value: string, unitText = ''): ItemFacts {
  const said = value.replace(/\s+/g, ' ').trim();
  const inName = /\(([^)]+)\)\s*$/.exec(name)?.[1]?.trim() ?? '';
  const unit = UNIT_CODES[unitText.trim().toUpperCase()] ?? (unitText.trim() || inName);
  const title = name.replace(/\([^)]*\)\s*$/, '').replace(/[_\s]+/g, ' ').trim();
  const one = (key: FactKey, found: string | undefined): ItemFacts => (found ? { [key]: found } : {});

  if (/^(?:(?:rated|input|output|total|nominal|max(?:imum)?)\s+)*(?:power|wattage|watts?)(?:\s+(?:rating|input|consumption|output))?$/i.test(title)) {
    return one('power', power(said, unit || (/wattage|watts?/i.test(title) ? 'W' : '')));
  }
  if (/^colou?r(?: ?(?:name|way))?$/i.test(title)) {
    return one('colour', colour(said));
  }
  if (/^(?:product\s+)?brand$|^manufacturer$/i.test(title)) {
    const brand = said.replace(/\s+/g, ' ').trim();
    return brand.length >= 2 && brand.length <= 40 && /\p{L}/u.test(brand) && !/^(?:n\/?a|none|unknown|generic|unbranded)$/i.test(brand)
      ? { brand }
      : {};
  }
  if (/^(?:device )?(?:screen|display)(?: (?:size|diagonal))?$/i.test(title)) {
    return one('screenSize', screenSize(said, unit));
  }
  if (/^(?:product )?size$|^(?:cable )?length$/i.test(title)) {
    return one('size', sizeValue(said, unit));
  }
  if (/^(?:(?:product|item|overall|unit|external|internal)\s+)*dimensions?(?:\s+[lw]\s*[x×*]\s*[wd]\s*[x×*]\s*h)?$/i.test(title)) {
    return one('dimensions', dimensions(said, unit));
  }
  if (/^(?:(?:product|item|net|unit)\s+)?(?:weight|mass)$/i.test(title)) {
    return one('weight', weight(said, unit));
  }
  if (/^(?:(?:internal|total|available|expandable|system)\s+)?(?:storage|memory|ram)(?:\s+(?:capacity|size|space))?$/i.test(title)) {
    return one('storage', storage(said, unit));
  }
  if (/^(?:compatible (?:with|devices?)|compatibility|works? with)$/i.test(title)) {
    return one('compatibleWith', compatibleWith(said));
  }
  if (/^(?:(?:rated|input|operating|nominal|supply) )*(?:voltage|volts)(?: rating)?$/i.test(title)) {
    return one('voltage', voltage(said));
  }
  if (/^place settings$/i.test(title)) {
    const amount = /^(\d+(?:\.\d)?)\s*(?:place settings)?$/i.exec(said)?.[1];
    return amount ? { capacity: amount } : {};
  }
  if (
    /^(?:(?:rated|total|overall|gross|net|wash(?:ing)?|dry(?:ing)?|battery|energy|useable|usable|nominal|storage|internal|water|tank)\s+)*(?:capacity|energy)$|^(?:dust )?bin (?:volume|capacity)$|^battery$|^(?:battery|usable|useable|nominal|rated|energy)\s+storage(?:\s+capacity)?$/i.test(
      title
    )
  ) {
    if (PERIODIC_ENERGY_VALUE.test(said) || PERIODIC_ENERGY_VALUE.test(unit) || CONSUMPTION_LABEL.test(title)) return {};
    const stored = storage(said, unit);
    if (stored) return one('storage', stored);
    return one('capacity', capacity(said, unit));
  }
  if (/^energy (?:star )?(?:rating|class|efficiency(?: (?:class|rating))?)$/i.test(title)) {
    return one('energyRating', energyRating(said));
  }
  return {};
}
