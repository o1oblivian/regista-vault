import { CATEGORY_LABELS, CATEGORY_SHORT_LABELS } from '@/features/assets/categories';
import type { ExtractedFields } from '@/features/capture/extract/parseDocumentText';
import type { Asset, AssetCategory } from '@/types/asset';

export type CategoryFilter = 'all' | AssetCategory;

const compact = (value: string | undefined): string => (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Everything a search can match on, in one lowercase string. */
function searchText(asset: Asset): string {
  return [
    asset.name,
    asset.secondName,
    asset.brand,
    asset.modelNumber,
    asset.serialNumber,
    asset.location,
    asset.store,
    CATEGORY_LABELS[asset.category],
    CATEGORY_SHORT_LABELS[asset.category],
  ]
    .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    .join(' ')
    .toLowerCase();
}

/**
 * Items matching the search words (all of them, in any order, anywhere in the name, brand, model, serial, room or
 * category) within the chosen category. An empty search keeps everything in the category.
 */
export function filterAssets(assets: readonly Asset[], query: string, category: CategoryFilter = 'all'): Asset[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const compactWords = words.map(compact).filter(Boolean);
  return assets.filter((asset) => {
    if (category !== 'all' && asset.category !== category) return false;
    if (words.length === 0) return true;
    const text = searchText(asset);
    const squashed = compact(text);
    // A serial typed without its dashes or spaces should still be found.
    return words.every((word, index) => text.includes(word) || (compactWords[index] ? squashed.includes(compactWords[index]) : false));
  });
}

/** The categories that have at least one item, in the app's usual order, so the filter never offers an empty one. */
export function categoriesInUse(assets: readonly Asset[]): AssetCategory[] {
  const present = new Set(assets.map((asset) => asset.category));
  return (Object.keys(CATEGORY_LABELS) as AssetCategory[]).filter((id) => present.has(id));
}

/** The second line under an item's name: brand and model, else the serial number, else where it is kept. */
export function assetSubtitle(asset: Asset): string {
  const brandAndModel = [asset.brand, asset.modelNumber].map((part) => part.trim()).filter(Boolean).join(' · ');
  if (brandAndModel !== '') return brandAndModel;
  if (asset.serialNumber?.trim()) return `Serial ${asset.serialNumber.trim()}`;
  if (asset.location.trim() !== '') return asset.location.trim();
  return CATEGORY_SHORT_LABELS[asset.category];
}

const SERIAL_SCORE = 100;
const MODEL_SCORE = 60;
const BRAND_BONUS = 15;

function sameModel(a: string, b: string): boolean {
  if (a === '' || b === '') return false;
  if (a === b) return true;
  return Math.min(a.length, b.length) >= 5 && (a.includes(b) || b.includes(a));
}

/**
 * The one item a receipt or label most likely belongs to, going by what was read from it: a serial number first, then a
 * model number, then a brand that only one item has. It stays quiet when two items fit equally well, because a wrong
 * suggestion is worse than none.
 */
export function suggestAsset(assets: readonly Asset[], fields: ExtractedFields | null | undefined): Asset | null {
  if (!fields) return null;
  const serial = compact(fields.serialNumber);
  const model = compact(fields.modelNumber);
  const brand = compact(fields.brand);
  if (serial === '' && model === '' && brand === '') return null;

  const scored = assets
    .map((asset) => {
      let score = 0;
      if (serial.length >= 5 && compact(asset.serialNumber) === serial) score = SERIAL_SCORE;
      else if (sameModel(model, compact(asset.modelNumber))) score = MODEL_SCORE;
      if (score > 0 && brand !== '' && compact(asset.brand) === brand) score += BRAND_BONUS;
      return { asset, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    if (scored.length > 1 && scored[1].score === scored[0].score) return null;
    return scored[0].asset;
  }

  if (brand !== '' && model === '' && serial === '') {
    const sameBrand = assets.filter((asset) => compact(asset.brand) === brand);
    if (sameBrand.length === 1) return sameBrand[0];
  }
  return null;
}