/** The Step 5 details that a rating plate or a product page can state. */
export const FACT_KEYS = [
  'brand',
  'modelNumber',
  'serialNumber',
  'capacity',
  'power',
  'voltage',
  'energyRating',
  'manufactureDate',
  'source',
] as const;

export type FactKey = (typeof FACT_KEYS)[number];

/** Only what was clearly stated. A detail that was missing, or stated two ways, is left out. */
export type ItemFacts = Partial<Record<FactKey, string>>;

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

const UNIT_CODES: Record<string, string> = { WTT: 'W', KWT: 'kW', VLT: 'V', LTR: 'L', MLT: 'ml', KGM: 'kg' };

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

function capacity(value: string, unit: string): string | undefined {
  const match = /^(\d[\d.,]*)\s*(litres?|liters?|ltrs?|l|ml|kg|kw|kva|va|btu(?:\/h)?|cu\.?\s*ft\.?)?$/i.exec(value);
  const stated = (match?.[2] ?? unit).trim();
  if (!match || !/^(?:litres?|liters?|ltrs?|l|ml|kg|kw|kva|va|btu(?:\/h)?|cu\.?\s*ft\.?)$/i.test(stated)) return undefined;
  const amount = toNumber(match[1] ?? '');
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  return `${amount} ${/^l/i.test(stated) ? 'L' : stated}`;
}

function energyRating(value: string): string | undefined {
  if (/^[A-G]\+{0,3}$/.test(value)) return value;
  const stars = /^(\d{1,2}(?:\.\d)?)\s*(?:-?\s*stars?)?$/i.exec(value)?.[1];
  return stars && Number(stars) > 0 && Number(stars) <= 10 ? `${Number(stars)} stars` : undefined;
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

  if (/^(?:(?:rated|input|total|max(?:imum)?) )*(?:power|wattage)(?: (?:rating|input|consumption))?$/i.test(title)) {
    return one('power', power(said, unit || (/wattage/i.test(title) ? 'W' : '')));
  }
  if (/^(?:(?:rated|input|operating|nominal|supply) )*(?:voltage|volts)(?: rating)?$/i.test(title)) {
    return one('voltage', voltage(said));
  }
  if (/^place settings$/i.test(title)) {
    const amount = /^(\d+(?:\.\d)?)\s*(?:place settings)?$/i.exec(said)?.[1];
    return amount ? { capacity: amount } : {};
  }
  if (/^(?:(?:rated|total|overall|gross|net|wash(?:ing)?|dry(?:ing)?) )*capacity$|^(?:dust )?bin (?:volume|capacity)$/i.test(title)) {
    return one('capacity', capacity(said, unit));
  }
  if (/^energy (?:star )?(?:rating|class|efficiency(?: (?:class|rating))?)$/i.test(title)) {
    return one('energyRating', energyRating(said));
  }
  return {};
}
