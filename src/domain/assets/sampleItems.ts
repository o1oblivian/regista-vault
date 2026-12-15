import { addDaysIso, addMonthsIso } from '@/lib/dates';
import type { NewAssetInput } from '@/types/asset';

/** Ids of the sample items. The `seed-` start is what keeps them out of sync, the free allowance and shared homes. */
export const SAMPLE_ID_PREFIX = 'seed-sample-';

/**
 * True for a sample item: the ones Regista can load for a look around, and the older built-in showcase (`seed-`)
 * and developer demo (`demo-`) rows. These are never synced, backed up, exported, reminded about or counted
 * against the free allowance. One test, so every place that leaves samples out agrees.
 */
export function isSampleId(id: string): boolean {
  return id.startsWith('seed-') || id.startsWith('demo-');
}

export interface SampleItem {
  id: string;
  input: NewAssetInput;
}

interface SampleSpec {
  slug: string;
  name: string;
  modelNumber: string;
  category: NewAssetInput['category'];
  price: number;
  location: string;
  /** How long ago it was bought, in days. */
  boughtDaysAgo: number;
  warrantyMonths: number;
  specs: Record<string, string>;
}

/**
 * Four everyday things, bought at different times so the home screen shows what it does: one with plenty of cover
 * left, one whose warranty is about to end, one that has lapsed, and one with a long warranty. Text only, no
 * photos or receipts, so loading them touches no files.
 */
const SAMPLES: readonly SampleSpec[] = [
  {
    slug: 'coffee',
    name: 'Sample coffee machine',
    modelNumber: 'ES-100',
    category: 'appliances',
    price: 649,
    location: 'Kitchen',
    boughtDaysAgo: 90,
    warrantyMonths: 24,
    specs: { Colour: 'Steel' },
  },
  {
    slug: 'tv',
    name: 'Sample 55-inch TV',
    modelNumber: 'TV-55',
    category: 'electronics',
    price: 1199,
    location: 'Living room',
    boughtDaysAgo: 670,
    warrantyMonths: 24,
    specs: { Screen: '55 inch' },
  },
  {
    slug: 'headphones',
    name: 'Sample headphones',
    modelNumber: 'HP-300',
    category: 'audio',
    price: 349,
    location: 'Study',
    boughtDaysAgo: 540,
    warrantyMonths: 12,
    specs: { Type: 'Over-ear' },
  },
  {
    slug: 'drill',
    name: 'Sample cordless drill',
    modelNumber: 'CD-18',
    category: 'machinery',
    price: 229,
    location: 'Garage',
    boughtDaysAgo: 150,
    warrantyMonths: 36,
    specs: { Battery: '18 V' },
  },
];

/** The sample items as they would be bought, with every date counted back from `today`. */
export function buildSampleItems(today: string, currency: string): SampleItem[] {
  return SAMPLES.map((sample) => {
    const purchaseDate = addDaysIso(today, -sample.boughtDaysAgo);
    return {
      id: `${SAMPLE_ID_PREFIX}${sample.slug}`,
      input: {
        name: sample.name,
        brand: 'Sample',
        modelNumber: sample.modelNumber,
        category: sample.category,
        recordClass: 'personal',
        purchasePrice: sample.price,
        currency,
        purchaseDate,
        warrantyEndDate: addMonthsIso(purchaseDate, sample.warrantyMonths),
        photoUrl: '',
        location: sample.location,
        specs: sample.specs,
      },
    };
  });
}
