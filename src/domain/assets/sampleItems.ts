import { addDaysIso, addMonthsIso } from '@/lib/dates';
import { samplePhotoUri } from '@/lib/samplePhotoUri';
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

/**
 * The list the home screen shows. Samples stay while they are the only items. Once the owner has saved
 * something, or has sent the samples away, the samples are left out.
 */
export function withoutDismissedSamples<T extends { id: string }>(assets: readonly T[], dismissed: boolean): T[] {
  if (dismissed || assets.some((asset) => !isSampleId(asset.id))) {
    return assets.filter((asset) => !isSampleId(asset.id));
  }
  return [...assets];
}

/** How many studio photographs each sample item carries: the cover and the ones to swipe through. */
export const SAMPLE_PHOTO_COUNT = 4;

export interface SampleItem {
  id: string;
  input: NewAssetInput;
  /** Addresses of the photos after the cover, in the order they are swiped through. The cover is `input.photoUrl`. */
  extraPhotos: string[];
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
 * left, one whose warranty is about to end, one that has lapsed, and one with a long warranty. Each has four studio
 * photographs that ship with the app. There are no receipts or files, so loading them copies nothing. The brand is
 * part of the name, so the list shows "Sony WH-1000XM5 Wireless Headphones" whole.
 */
const SAMPLES: readonly SampleSpec[] = [
  {
    slug: 'coffee',
    name: 'Breville Barista Express Coffee Machine',
    modelNumber: 'ES-100',
    category: 'appliances',
    price: 649,
    location: 'Kitchen',
    boughtDaysAgo: 90,
    warrantyMonths: 24,
    specs: { Colour: 'Brushed stainless steel', Grinder: 'Built-in conical burr' },
  },
  {
    slug: 'tv',
    name: 'LG C4 55-Inch OLED Smart TV',
    modelNumber: 'TV-55',
    category: 'electronics',
    price: 1199,
    location: 'Living room',
    boughtDaysAgo: 670,
    warrantyMonths: 24,
    specs: { Screen: '55 inch OLED', Resolution: '4K' },
  },
  {
    slug: 'headphones',
    name: 'Sony WH-1000XM5 Wireless Headphones',
    modelNumber: 'HP-300',
    category: 'audio',
    price: 349,
    location: 'Study',
    boughtDaysAgo: 540,
    warrantyMonths: 12,
    specs: { Type: 'Over-ear, noise cancelling', Colour: 'Black' },
  },
  {
    slug: 'drill',
    name: 'DeWalt 18V Brushless Cordless Drill',
    modelNumber: 'CD-18',
    category: 'machinery',
    price: 229,
    location: 'Garage',
    boughtDaysAgo: 150,
    warrantyMonths: 36,
    specs: { Battery: '18 V', Motor: 'Brushless' },
  },
];

/** The sample items as they would be bought, with every date counted back from `today`. */
export function buildSampleItems(today: string, currency: string): SampleItem[] {
  return SAMPLES.map((sample) => {
    const purchaseDate = addDaysIso(today, -sample.boughtDaysAgo);
    const photos = Array.from({ length: SAMPLE_PHOTO_COUNT }, (_, index) => samplePhotoUri(sample.slug, index + 1));
    return {
      id: `${SAMPLE_ID_PREFIX}${sample.slug}`,
      input: {
        name: sample.name,
        brand: '',
        modelNumber: sample.modelNumber,
        category: sample.category,
        recordClass: 'personal',
        purchasePrice: sample.price,
        currency,
        purchaseDate,
        warrantyEndDate: addMonthsIso(purchaseDate, sample.warrantyMonths),
        photoUrl: photos[0] ?? '',
        location: sample.location,
        specs: sample.specs,
      },
      extraPhotos: photos.slice(1),
    };
  });
}
