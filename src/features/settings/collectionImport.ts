import { CATEGORY_LABELS, CATEGORY_SHORT_LABELS } from '@/domain/assets/categories';
import { LEGACY_CATEGORY_MAP } from '@/features/assets/legacyCategory';
import { parseCsv } from '@/lib/csv';
import { addMonthsIso, isValidIsoDate } from '@/lib/dates';
import { getActiveCurrency, parseMoneyInput } from '@/lib/money';
import { ASSET_CATEGORIES, type Asset, type AssetCategory, type NewAssetInput } from '@/types/asset';

export interface ImportProblem {
  /** 1-based spreadsheet row, counting the header as row 1. */
  row: number;
  message: string;
}

export interface ParsedCollection {
  items: NewAssetInput[];
  problems: ImportProblem[];
}

const HEADER_ALIASES: Record<string, string> = {
  name: 'name',
  brand: 'brand',
  model: 'model',
  'model number': 'model',
  category: 'category',
  'serial number': 'serial',
  serial: 'serial',
  'purchase date': 'purchaseDate',
  'purchase price': 'price',
  price: 'price',
  currency: 'currency',
  'purchased from': 'store',
  store: 'store',
  'warranty provider': 'provider',
  'warranty ends': 'warrantyEnd',
  location: 'location',
  'next service': 'nextService',
  'second name': 'secondName',
};

const CATEGORY_LOOKUP = new Map<string, AssetCategory>([
  ...ASSET_CATEGORIES.map((category): [string, AssetCategory] => [category, category]),
  ...ASSET_CATEGORIES.map((category): [string, AssetCategory] => [CATEGORY_LABELS[category].toLowerCase(), category]),
  ...ASSET_CATEGORIES.map((category): [string, AssetCategory] => [CATEGORY_SHORT_LABELS[category].toLowerCase(), category]),
  // Spreadsheets exported before the nine categories, and the old name for tools.
  ...Object.entries(LEGACY_CATEGORY_MAP),
  ['garage', 'machinery'],
]);

/** Identifies an item for duplicate detection: the same name, serial and purchase date is the same piece. */
export function importKey(item: Pick<Asset, 'name' | 'serialNumber' | 'purchaseDate'>): string {
  return [item.name.trim().toLowerCase(), (item.serialNumber ?? '').trim().toLowerCase(), item.purchaseDate].join('|');
}

/**
 * Reads a spreadsheet exported by Regista (or one with the same column names) into items ready to create.
 * Every bad row is reported with its row number and skipped; good rows still import. Proof status is never
 * read from the file: it is derived from the evidence attached in the app.
 */
export function parseCollectionCsv(text: string): ParsedCollection {
  const rows = parseCsv(text);
  const items: NewAssetInput[] = [];
  const problems: ImportProblem[] = [];

  if (rows.length === 0) return { items, problems: [{ row: 1, message: 'The file is empty.' }] };

  const columns = new Map<string, number>();
  rows[0].forEach((heading, index) => {
    const field = HEADER_ALIASES[heading.trim().toLowerCase()];
    if (field && !columns.has(field)) columns.set(field, index);
  });
  for (const required of ['name', 'category', 'price', 'purchaseDate']) {
    if (!columns.has(required)) {
      return { items, problems: [{ row: 1, message: `The "${required}" column is missing, so this is not a Regista spreadsheet.` }] };
    }
  }

  const cell = (row: readonly string[], field: string): string => {
    const index = columns.get(field);
    return index === undefined ? '' : (row[index] ?? '').trim();
  };

  rows.slice(1).forEach((row, offset) => {
    const rowNumber = offset + 2;
    const fail = (message: string): void => {
      problems.push({ row: rowNumber, message });
    };

    const name = cell(row, 'name');
    if (name === '') return fail('Name is empty.');

    const category = CATEGORY_LOOKUP.get(cell(row, 'category').toLowerCase());
    if (!category) return fail(`"${cell(row, 'category')}" is not a known category.`);

    const price = parseMoneyInput(cell(row, 'price'));
    if (price === null) return fail(`"${cell(row, 'price')}" is not a valid price.`);

    const purchaseDate = cell(row, 'purchaseDate');
    if (!isValidIsoDate(purchaseDate)) return fail(`Purchase date "${purchaseDate}" must look like 2026-01-31.`);

    const warrantyText = cell(row, 'warrantyEnd');
    if (warrantyText !== '' && !isValidIsoDate(warrantyText)) {
      return fail(`Warranty end "${warrantyText}" must look like 2026-01-31.`);
    }
    const nextServiceText = cell(row, 'nextService');
    if (nextServiceText !== '' && !isValidIsoDate(nextServiceText)) {
      return fail(`Next service "${nextServiceText}" must look like 2026-01-31.`);
    }

    items.push({
      name,
      brand: cell(row, 'brand') || 'Unbranded',
      modelNumber: cell(row, 'model') || 'N/A',
      category,
      serialNumber: cell(row, 'serial') || undefined,
      purchasePrice: price,
      currency: (cell(row, 'currency') || getActiveCurrency()).toUpperCase(),
      purchaseDate,
      warrantyEndDate: warrantyText || addMonthsIso(purchaseDate, 12),
      warrantyProvider: cell(row, 'provider') || undefined,
      store: cell(row, 'store') || undefined,
      photoUrl: '',
      location: cell(row, 'location') || 'Unsorted',
      specs: {},
      nextServiceDate: nextServiceText || undefined,
      secondName: cell(row, 'secondName') || undefined,
    });
  });

  return { items, problems };
}
