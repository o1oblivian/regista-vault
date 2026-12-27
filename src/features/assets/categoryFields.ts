import { findType } from '@/features/registry/registry';
import { findImei, isValidImei, normalizeImei, normalizeMac, normalizeVin } from '@/lib/identifiers';
import type { AssetCategory } from '@/types/asset';

/**
 * The facts worth recording for each kind of item. A phone has an IMEI, a pair of shoes has a size and a colour,
 * a bike has a frame number, a bottle of wine has a vintage. Serial number and model number are on every item and
 * live in their own fields; everything here is stored as an ordinary spec row under `key`, so it is saved, synced,
 * exported and shown on the item screen like any other spec, and a scan fills it the same way.
 */
export interface CategoryField {
  /** The spec row's name. A scan writes the same key, so the form picks its value up. */
  key: string;
  label: string;
  placeholder?: string;
  /** Digits only, for numbers a person types on a number pad. */
  numeric?: boolean;
  /** Identifier-style values (IMEI, VIN, asset tag) are typed in capitals. */
  capitals?: boolean;
  /** Tidies a typed or scanned value. Returns it unchanged when there is nothing to do. */
  normalize?: (value: string) => string;
  /** A plain sentence when the value looks wrong. Advisory: it never blocks saving. */
  hint?: (value: string) => string | undefined;
}

const text = (key: string, label = key, placeholder?: string): CategoryField => ({ key, label, ...(placeholder ? { placeholder } : {}) });
const code = (key: string, label = key, placeholder?: string): CategoryField => ({
  key,
  label,
  capitals: true,
  ...(placeholder ? { placeholder } : {}),
});

const IMEI: CategoryField = {
  key: 'IMEI',
  label: 'IMEI',
  placeholder: '15 digits. Dial *#06# to see it',
  numeric: true,
  normalize: normalizeImei,
  hint: (value) => {
    const digits = normalizeImei(value);
    if (digits === '') return undefined;
    if (digits.length !== 15) return 'An IMEI has 15 digits. Dial *#06# on the phone to see it.';
    return isValidImei(digits) ? undefined : 'This IMEI does not pass its check digit. Look at the last digits again.';
  },
};

const IMEI_2: CategoryField = { ...IMEI, key: 'IMEI 2', label: 'IMEI 2 (dual SIM)', placeholder: 'Second SIM, if it has one' };

const MAC: CategoryField = {
  key: 'MAC address',
  label: 'MAC address',
  placeholder: 'AA:BB:CC:DD:EE:FF',
  capitals: true,
  normalize: (value) => normalizeMac(value) || value.trim(),
  hint: (value) => (value.trim() === '' || normalizeMac(value) !== '' ? undefined : 'A MAC address has 12 letters and digits, such as AA:BB:CC:DD:EE:FF.'),
};

const VIN: CategoryField = {
  key: 'VIN',
  label: 'VIN',
  placeholder: '17 characters',
  capitals: true,
  normalize: (value) => normalizeVin(value) || value.trim().toUpperCase(),
  hint: (value) => (value.trim() === '' || normalizeVin(value) !== '' ? undefined : 'A VIN has 17 letters and digits and never uses I, O or Q.'),
};

const COLOUR = text('Colour');
const SIZE = text('Size');
const MATERIAL = text('Material');
const STORAGE = text('Storage', 'Storage', '256 GB');
const VOLTAGE = text('Voltage', 'Voltage', '240 V');
// No example figure: greyed "1000" reads as a value the app guessed.
const POWER = text('Power (W)');
const MANUFACTURED = text('Manufacture date', 'Manufacture date', 'MM/YYYY, from the plate');
const BATCH = code('Batch / PO', 'Batch or PO number');
const ASSET_TAG = code('Asset tag');
const CALIBRATION = text('Calibration due', 'Calibration due date');

/**
 * What each category records, in the order the form shows it. Every category has an entry on purpose: adding a
 * category without deciding its fields does not compile.
 */
export const CATEGORY_FIELDS: Readonly<Record<AssetCategory, readonly CategoryField[]>> = {
  footwear: [SIZE, COLOUR, BATCH],
  bags: [COLOUR, MATERIAL, SIZE, text('Date code')],
  accessories: [SIZE, COLOUR, MATERIAL, text('Compatible with')],
  watches: [text('Case size'), text('Movement'), text('Strap / bracelet')],
  jewellery: [text('Metal', 'Metal and purity', '18k gold'), text('Stone'), text('Carat weight'), text('Ring size'), text('Hallmark')],
  tech: [text('Processor'), text('Memory'), STORAGE, text('Screen size'), text('Operating system'), MAC],
  electronics: [IMEI, IMEI_2, STORAGE, COLOUR, text('Screen size'), MAC],
  cameras: [text('Lens serial'), text('Shutter count'), text('Lens mount')],
  audio: [COLOUR, POWER, text('Connectivity')],
  machinery: [VOLTAGE, POWER, text('Battery', 'Battery', '18 V / 5 Ah'), MANUFACTURED],
  cars: [VIN, text('Registration', 'Registration plate'), text('Odometer')],
  garden: [text('Fuel', 'Fuel', 'Petrol'), POWER, MANUFACTURED],
  safety: [text('Expiry', 'Expiry', 'MM/YYYY'), text('Type', 'Type', 'Foam, 4.5 kg')],
  appliances: [text('Capacity'), POWER, VOLTAGE, text('Energy rating'), MANUFACTURED],
  mobility: [code('Frame number'), text('Frame size'), COLOUR, text('Battery', 'Battery', '500 Wh'), text('Motor', 'Motor', '250 W')],
  fitness: [text('Max user weight'), POWER, MANUFACTURED],
  gaming: [STORAGE, text('Region'), COLOUR],
  outdoor: [SIZE, COLOUR, text('Length')],
  instruments: [text('Finish'), text('Year made'), text('Body / size')],
  eyewear: [text('Frame size', 'Frame size', '52-18-140'), text('Lens type'), COLOUR],
  furniture: [text('Dimensions', 'Dimensions', 'W x D x H'), MATERIAL, COLOUR],
  fragrance: [text('Size', 'Size', '100 ml'), text('Concentration', 'Concentration', 'Eau de parfum'), BATCH],
  apparel: [SIZE, COLOUR, MATERIAL, text('Season')],
  collectibles: [text('Edition', 'Edition or number'), text('Artist or maker'), text('Year'), text('Certificate number')],
  wine: [text('Vintage'), text('Volume', 'Volume', '750 ml'), text('Region'), text('ABV', 'Alcohol (%)'), text('Bottle number')],

  it: [ASSET_TAG, MAC, text('Operating system'), text('Assigned to')],
  plant: [VOLTAGE, POWER, MANUFACTURED, text('Operating hours'), ASSET_TAG],
  trades: [VOLTAGE, text('Test and tag due', 'Test and tag due date'), ASSET_TAG],
  vehicles: [VIN, text('Registration', 'Registration plate'), code('Engine number'), text('Odometer')],
  fitout: [ASSET_TAG, MATERIAL, COLOUR],
  hospitality: [VOLTAGE, POWER, text('Capacity'), ASSET_TAG],
  retail: [code('Terminal ID'), MAC, ASSET_TAG],
  studio: [POWER, text('Lens serial'), ASSET_TAG],
  warehouse: [text('Capacity'), ASSET_TAG, text('Inspection due', 'Inspection due date')],
  security: [ASSET_TAG, text('Install date'), text('Inspection due', 'Inspection due date')],
  grounds: [text('Fuel', 'Fuel', 'Petrol'), POWER, MANUFACTURED, ASSET_TAG],
  facility: [text('Capacity'), VOLTAGE, MANUFACTURED, ASSET_TAG],
  clinical: [CALIBRATION, ASSET_TAG, MANUFACTURED],
  telecom: [IMEI, text('Frequency', 'Frequency (MHz)'), ASSET_TAG],
  testing: [CALIBRATION, text('Range'), ASSET_TAG],
};

const CELLULAR_TYPES = new Set(['phone', 'biz-phone']);
const CELLULAR_WORDS =
  /\b(?:phones?|iphones?|smartphones?|cellphones?|cellular|imei|dual[\s-]?sim)\b|\b(?:mobile|cell) phones?\b/i;
/** Model names that are a handset even when the title never says "phone". Tablets, watches, buds and cases stay out. */
const HANDSET_MODEL =
  /\bpixel\s+(?:\d{1,2}[a-z]?|fold)\b|\bgalaxy\s+(?:(?:s|z|a|m|f|note)\s*)?\d{1,2}\b|\bgalaxy\s+(?:z\s*)?(?:fold|flip|ultra)\b/i;
const NOT_A_HANDSET = /\b(?:buds|watch|tab|tablet|book|ring|headphones?)\b/i;
const PHONE_ACCESSORY = /\b(?:case|cover|charger|cable|protector|holder|mount|skin)\b/i;

/** IMEI and the second SIM's IMEI. Both stay optional, and neither blocks the form when left blank. */
export function isImeiKey(key: string): boolean {
  return sameKey(key, 'IMEI') || sameKey(key, 'IMEI 2');
}

/** The network hardware address row. Shown only for networked devices, or when a scan already filled one. */
export function isMacKey(key: string): boolean {
  return sameKey(key, 'MAC address');
}

const MAC_CATEGORIES = new Set<AssetCategory>(['tech', 'it', 'retail']);
const NETWORK_DEVICE_FIELDS = /\b(?:laptop|desktop|computer|pc|macbook|imac|chromebook|smartphone|phone|iphone|ipad|tablet|pixel|galaxy|printer|scanner|router|modem|network|wi-?fi|bluetooth|smart\s?tv|stream(?:ing)?|console|playstation|xbox|switch|pos|terminal)\b/i;
const NETWORK_TYPES = new Set(['laptop', 'desktop', 'phone', 'tablet', 'printer', 'terminal', 'pos', 'router', 'modem', 'server']);

/** Computers and point-of-sale always can show a MAC address; other categories only for a networked device. */
export function looksNetworked(category: AssetCategory | '', itemType: string, ...texts: string[]): boolean {
  if (category !== '' && MAC_CATEGORIES.has(category)) return true;
  if (NETWORK_TYPES.has(itemType)) return true;
  return texts.some((text) => NETWORK_DEVICE_FIELDS.test(text));
}

/**
 * A phone keeps IMEI / IMEI 2 as its primary identifiers, so its MAC address waits under More details unless a
 * value has already been saved. Other networked devices keep MAC in the primary details.
 */
export function macInMoreDetails(phone: boolean, hasValue: boolean): boolean {
  return phone && !hasValue;
}

/**
 * A phone, or another cellular device. The phone item types count, and so does a title or scan that names a
 * phone or carries an IMEI. A phone case or charger does not.
 */
export function looksCellular(itemType: string, ...texts: string[]): boolean {
  if (CELLULAR_TYPES.has(itemType)) return true;
  return texts.some((text) => {
    const value = text.trim();
    if (value === '') return false;
    if (PHONE_ACCESSORY.test(value) && !/\bimei\b/i.test(value) && findImei(value) === undefined) return false;
    if (NOT_A_HANDSET.test(value) && !CELLULAR_WORDS.test(value) && findImei(value) === undefined) return false;
    return CELLULAR_WORDS.test(value) || HANDSET_MODEL.test(value) || findImei(value) !== undefined;
  });
}

/** A key compared without case, spacing or punctuation, so "IMEI" and "imei " are the same spec. */
export function sameKey(a: string, b: string): boolean {
  const flat = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return flat(a) !== '' && flat(a) === flat(b);
}

/**
 * The fields to show for an item: its category's, then any the registered item type adds (a "Phone" type brings
 * "Storage" and "IMEI"; one the category already has is not repeated). Both sets are plain text fields at worst.
 */
const ELECTRIC_OPERATION = /\b(?:battery|cordless|electric|li-ion|liion|lithium|robotic)\b/i;
const FUEL_TOKEN = /\b(?:petrol|diesel|gasoline|gas|unleaded|lpg|fuel)\b/i;
const flatKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

/** A placeholder example is only shown when the item text or extracted specs actually support it. */
function supportedField(field: CategoryField, context: string): CategoryField {
  if (!field.placeholder) return field;
  let placeholder: string | undefined = field.placeholder;
  if (sameKey(field.key, 'Fuel')) {
    if (ELECTRIC_OPERATION.test(context) || !FUEL_TOKEN.test(context) || !flatKey(context).includes(flatKey(field.placeholder))) {
      placeholder = undefined;
    }
  } else if (sameKey(field.key, 'Battery') && /\d\s*v/i.test(field.placeholder) && /ah/i.test(field.placeholder)) {
    if (!flatKey(context).includes(flatKey(field.placeholder))) placeholder = undefined;
  }
  if (placeholder === field.placeholder) return field;
  if (placeholder) return { ...field, placeholder };
  const { placeholder: _removed, ...rest } = field;
  return rest;
}

export function categoryFieldsFor(category: AssetCategory | '', itemType = '', phoneText: readonly string[] = []): CategoryField[] {
  if (category === '') return [];
  const fields = [...CATEGORY_FIELDS[category]];
  const extra = itemType === '' ? [] : (findType(itemType)?.specs ?? []);
  for (const key of extra) {
    if (!fields.some((field) => sameKey(field.key, key))) fields.push(key.toLowerCase() === 'imei' ? IMEI : text(key));
  }
  // A phone filed under Computers, or any other category, still needs both IMEI rows. They stay optional.
  if (looksCellular(itemType, ...phoneText)) {
    if (!fields.some((field) => sameKey(field.key, 'IMEI'))) fields.unshift(IMEI);
    if (!fields.some((field) => sameKey(field.key, 'IMEI 2'))) {
      const at = fields.findIndex((field) => sameKey(field.key, 'IMEI'));
      fields.splice(at + 1, 0, IMEI_2);
    }
  }
  const context = phoneText.join(' ');
  return fields.map((field) => supportedField(field, context));
}

interface Row {
  id: string;
  key: string;
  value: string;
}

/** The value a spec row holds for a key, or an empty string. */
export function specValue(rows: readonly Row[], key: string): string {
  return rows.find((row) => sameKey(row.key, key))?.value ?? '';
}

/**
 * The rows with one key set. An existing row is updated in place; a new key adds a row, replacing the empty row
 * the form starts with; an emptied value leaves its row blank (blank rows are dropped when the item is saved).
 */
export function withSpecValue<R extends Row>(rows: readonly R[], key: string, value: string, makeRow: (key: string, value: string) => R): R[] {
  const at = rows.findIndex((row) => sameKey(row.key, key));
  if (at !== -1) return rows.map((row, index) => (index === at ? { ...row, value } : row));
  if (value.trim() === '') return [...rows];
  const blank = rows.findIndex((row) => row.key.trim() === '' && row.value.trim() === '');
  const added = makeRow(key, value);
  if (blank === -1) return [...rows, added];
  return rows.map((row, index) => (index === blank ? added : row));
}

/** The rows that no category field owns: what the free-form specs list shows. */
export function otherSpecRows<R extends Row>(rows: readonly R[], fields: readonly CategoryField[]): R[] {
  return rows.filter((row) => !fields.some((field) => sameKey(field.key, row.key)));
}

/** Puts an edited free-form list back with the rows the category fields own. Their order is kept. */
export function mergeSpecRows<R extends Row>(all: readonly R[], fields: readonly CategoryField[], others: readonly R[]): R[] {
  const owned = all.filter((row) => fields.some((field) => sameKey(field.key, row.key)));
  return [...owned, ...others];
}
