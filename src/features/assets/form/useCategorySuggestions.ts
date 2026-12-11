import { useEffect, useMemo, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import { brandCategoryHistory } from '@/db/repositories/categoryHistory';
import { recallProduct } from '@/db/repositories/productMemory';
import type { AssetCategory } from '@/types/asset';

import { suggestCategories, type CategorySuggestion } from '../categorySuggestions';

export interface CategorySuggestionInput {
  name: string;
  brand: string;
  modelNumber: string;
  itemType?: string;
  /** What a barcode lookup or product page said about the item, when one was scanned. */
  listing?: string;
  /** Text read off the printed label. */
  label?: string;
  /** The category the scan found this product filed under before, when it did. */
  remembered?: AssetCategory;
  allowed: readonly AssetCategory[];
  /** The item being edited, so its own record is not counted as the owner's habit. */
  excludeId?: string;
  /** False on an existing item: what it was filed under last time is not a reason to move it. */
  useMemory?: boolean;
  max?: number;
}

/** How long typing must pause before this phone's own records are asked. */
const SETTLE_MS = 250;

/**
 * The likely categories for the item as it stands, best first, with the reason for each. The name, brand, model, scan
 * and label are read as they change. This phone's own records join in a moment later: how the owner filed the same
 * brand before, and what they filed under this model number.
 */
export function useCategorySuggestions(input: CategorySuggestionInput): CategorySuggestion[] {
  const db = useSQLiteContext();
  const { name, brand, modelNumber, itemType, listing, label, remembered, allowed, excludeId, useMemory = true, max = 3 } = input;
  const [history, setHistory] = useState<{ key: string; counts: Partial<Record<AssetCategory, number>> } | null>(null);
  const [recalled, setRecalled] = useState<{ key: string; category?: AssetCategory } | null>(null);

  const brandKey = brand.trim().toLowerCase();
  const modelKey = modelNumber.trim();
  const allowedKey = allowed.join('|');
  const permitted = useMemo(() => (allowedKey === '' ? [] : (allowedKey.split('|') as AssetCategory[])), [allowedKey]);

  useEffect(() => {
    if (brandKey.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      brandCategoryHistory(db, brandKey, excludeId)
        .then((counts) => {
          if (!cancelled) setHistory({ key: brandKey, counts });
        })
        .catch(() => undefined);
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [db, brandKey, excludeId]);

  useEffect(() => {
    if (!useMemory || modelKey.length < 4) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      recallProduct(db, { modelNumber: modelKey })
        .then((product) => {
          if (!cancelled) setRecalled({ key: modelKey, category: product?.category });
        })
        .catch(() => undefined);
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [db, modelKey, useMemory]);

  const brandHistory = history?.key === brandKey ? history.counts : undefined;
  const recalledCategory = useMemory && recalled?.key === modelKey ? recalled.category : undefined;
  const rememberedCategory = useMemory ? (remembered ?? recalledCategory) : undefined;

  return useMemo(
    () =>
      suggestCategories(
        { name, brand, modelNumber, itemType, listing, label, remembered: rememberedCategory, brandHistory },
        permitted,
        max
      ),
    [name, brand, modelNumber, itemType, listing, label, rememberedCategory, brandHistory, permitted, max]
  );
}
