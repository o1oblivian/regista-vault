import type { AssetCategory } from '@/types/asset';

import { CATEGORY_SHORT_LABELS } from '../assets/categories';

export type CatalogFilterId = 'all' | AssetCategory;

export const CATALOG_CATEGORY_LABELS: Readonly<Record<AssetCategory, string>> = CATEGORY_SHORT_LABELS;