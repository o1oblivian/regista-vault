import { categoryFieldsFor, sameKey, withSpecValue } from '@/features/assets/categoryFields';
import { newSpecRow, type AssetFormValues, type SpecRow } from '@/features/assets/form/formValues';

import { FACT_KEYS, flat, type FactKey, type ItemFacts } from './itemFacts';

/** Where an automatic value came from. A higher number wins. What the owner typed is not here: nothing beats it. */
const RANK = {
  'rating plate': 3,
  'product page': 2,
  'barcode lookup': 1,
  'item photo': 1,
  receipt: 1,
  'category hint': 0,
} as const;

export type FactOrigin = keyof typeof RANK;

/** The automatic values now in the form. A filled field that is missing here, or differs, is the owner's own. */
export type FactOrigins = Partial<Record<FactKey, { origin: FactOrigin; value: string }>>;

type FormField = 'brand' | 'modelNumber' | 'serialNumber';
type SpecFact = Exclude<FactKey, FormField>;

/** The spec row each remaining detail is kept in. These are the names the category's own fields use. */
const SPEC_KEYS: Record<SpecFact, string> = {
  colour: 'Colour',
  size: 'Size',
  screenSize: 'Screen size',
  compatibleWith: 'Compatible with',
  capacity: 'Capacity',
  storage: 'Storage',
  dimensions: 'Dimensions',
  weight: 'Weight',
  power: 'Power (W)',
  voltage: 'Voltage',
  energyRating: 'Energy rating',
  manufactureDate: 'Manufacture date',
  source: 'Source',
};

const LABELS: Record<FactKey, string> = {
  brand: 'brand',
  modelNumber: 'model number',
  serialNumber: 'serial number',
  colour: 'colour',
  size: 'size',
  screenSize: 'screen size',
  compatibleWith: 'compatible with',
  capacity: 'capacity',
  storage: 'storage',
  dimensions: 'dimensions',
  weight: 'weight',
  power: 'power',
  voltage: 'voltage',
  energyRating: 'energy rating',
  manufactureDate: 'manufacture date',
  source: 'product link',
};

/** One field that was filled in, and what it held before, so it can be put back. */
/** True when a page result has anything besides its own URL to offer. */
export function hasPageDetails(facts: ItemFacts): boolean {
  return FACT_KEYS.some((key) => key !== 'source' && (facts[key] ?? '').trim() !== '');
}

/** A page fill only counts as "filled" when a field other than its source link was actually written. */
export function pageFillOutcome(filled: readonly FilledFact[]): 'filled' | 'nothing' {
  return filled.some((entry) => entry.key !== 'source') ? 'filled' : 'nothing';
}

export interface FilledFact {
  key: FactKey;
  label: string;
  /** What the form held for this detail straight after the fill. */
  value: string;
  /** Set when a weaker automatic value was replaced. */
  previous?: { row: string; value: string; origin: FactOrigin };
  /** Set when the value was guessed from listing copy rather than stated as a product specification. */
  inferred?: boolean;
}

type Values = Pick<AssetFormValues, FormField | 'specs' | 'category' | 'itemType'>;

const isFormField = (key: FactKey): key is FormField => key === 'brand' || key === 'modelNumber' || key === 'serialNumber';

function unitIn(key: string): string {
  return /^capacity \((.+)\)$/i.exec(key.trim())?.[1] ?? '';
}

/** The row holding a detail now. A capacity may be under any of its names, such as "Capacity (kg)". */
function heldRow(specs: readonly SpecRow[], key: SpecFact): SpecRow | undefined {
  return specs.find(
    (row) => row.value.trim() !== '' && (key === 'capacity' ? /^capacity\b/i.test(row.key.trim()) : sameKey(row.key, SPEC_KEYS[key]))
  );
}

/** What the form holds for a detail now. "450" under "Capacity (L)" reads as "450 L". */
export function currentFact(values: Values, key: FactKey): string {
  if (isFormField(key)) return values[key].trim();
  const row = heldRow(values.specs, key);
  if (!row) return '';
  const value = row.value.trim();
  const unit = unitIn(row.key);
  return unit && /^[\d.,]+$/.test(value) ? `${value} ${unit}` : value;
}

/** The row a new value belongs in. A fridge's own "Capacity (L)" is used when the unit matches. */
function targetRow(values: Values, key: SpecFact, stated: string): { row: string; value: string } {
  if (key === 'capacity') {
    const own = categoryFieldsFor(values.category, values.itemType).find((field) => unitIn(field.key) !== '')?.key;
    const [amount = '', unit = ''] = stated.split(' ');
    if (own && unitIn(own).toLowerCase() === unit.toLowerCase()) return { row: own, value: amount };
  }
  return { row: SPEC_KEYS[key], value: stated };
}

/** Where a field's value came from. Only a value that is still exactly what was filled in is automatic. */
function currentOrigin(values: Values, origins: FactOrigins, key: FactKey): FactOrigin | undefined {
  const known = origins[key];
  return known && known.value === currentFact(values, key) ? known.origin : undefined;
}

export interface MergeResult {
  patch: Partial<AssetFormValues>;
  filled: FilledFact[];
  origins: FactOrigins;
}

/**
 * Lays one source's facts over the form. A blank field is filled. A filled one changes only when its value is
 * automatic and this source is stronger, or is the same source read again. The owner's own values never change.
 * `skip` holds fields the owner emptied while the source was being read.
 */
export function mergeItemFacts(
  values: Values,
  origins: FactOrigins,
  facts: ItemFacts,
  origin: FactOrigin,
  skip: readonly FactKey[] = []
): MergeResult {
  const patch: Partial<AssetFormValues> = {};
  const filled: FilledFact[] = [];
  const next: FactOrigins = { ...origins };
  let specs = values.specs;

  for (const key of FACT_KEYS) {
    const value = facts[key];
    if (!value || skip.includes(key)) continue;
    // A serial number names one unit. Only that unit's own plate can state it.
    if (key === 'serialNumber' && origin !== 'rating plate') continue;
    const held = currentFact(values, key);
    const heldOrigin = currentOrigin(values, origins, key);
    if (held !== '') {
      if (!heldOrigin) continue;
      if (flat(held) === flat(value)) {
        // Two sources agree. The value stays, and is now as trusted as the stronger one.
        if (RANK[origin] > RANK[heldOrigin]) next[key] = { origin, value: held };
        continue;
      }
      // A link from the item's own code is not replaced by the page that happened to be opened.
      if (key === 'source' || (RANK[origin] <= RANK[heldOrigin] && origin !== heldOrigin)) continue;
    }

    let previous: FilledFact['previous'];
    if (isFormField(key)) {
      if (heldOrigin && held !== '') previous = { row: key, value: values[key], origin: heldOrigin };
      patch[key] = value;
    } else {
      const old = heldRow(specs, key);
      if (heldOrigin && old) {
        previous = { row: old.key, value: old.value, origin: heldOrigin };
        specs = withSpecValue(specs, old.key, '', newSpecRow);
      }
      const target = targetRow(values, key, value);
      specs = withSpecValue(specs, target.row, target.value, newSpecRow);
      patch.specs = specs;
    }
    const stored = currentFact({ ...values, ...patch }, key);
    next[key] = { origin, value: stored };
    const inferred = facts.inferred?.includes(key) ? true : false;
    filled.push({ key, label: LABELS[key], value: stored, ...(previous ? { previous } : {}), ...(inferred ? { inferred: true } : {}) });
  }
  return { patch, filled, origins: next };
}

/** Records the automatic values another part of the form has just written, by comparing before and after. */
export function noteOrigins(
  before: Values | null,
  after: Values,
  origins: FactOrigins,
  originOf: (key: FactKey, value: string) => FactOrigin
): FactOrigins {
  const next: FactOrigins = { ...origins };
  for (const key of FACT_KEYS) {
    const value = currentFact(after, key);
    if (value !== '' && (!before || currentFact(before, key) !== value)) next[key] = { origin: originOf(key, value), value };
  }
  return next;
}

/** Puts back what each field held before, except a field the owner has changed since. */
export function undoItemFacts(
  values: Values,
  origins: FactOrigins,
  filled: readonly FilledFact[]
): Pick<MergeResult, 'patch' | 'origins'> {
  const patch: Partial<AssetFormValues> = {};
  const next: FactOrigins = { ...origins };
  let specs = values.specs;
  for (const { key, value, previous } of filled) {
    if (!currentOrigin(values, origins, key) || currentFact(values, key) !== value) continue;
    if (isFormField(key)) {
      patch[key] = previous?.value ?? '';
    } else {
      const row = heldRow(specs, key);
      if (row) specs = withSpecValue(specs, row.key, '', newSpecRow);
      if (previous) specs = withSpecValue(specs, previous.row, previous.value, newSpecRow);
      patch.specs = specs;
    }
    if (previous) next[key] = { origin: previous.origin, value: currentFact({ ...values, ...patch }, key) };
    else delete next[key];
  }
  return { patch, origins: next };
}

/** Drops every record whose field no longer holds that value, so an edit stays the owner's even if typed back. */
export function pruneOrigins(values: Values, origins: FactOrigins): FactOrigins {
  const next: FactOrigins = {};
  for (const key of FACT_KEYS) {
    if (currentOrigin(values, origins, key)) next[key] = origins[key];
  }
  return next;
}
