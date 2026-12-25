import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll } from '@/db/query';
import { vaultItemSql } from '@/domain/vault/vaultPrivacy';
import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

import { assetVisible } from '../accountScope';
import { isVaultLocked } from '../vaultSession';

/**
 * How many of the owner's own items of one brand sit in each category, for the category suggestion to lean on: someone
 * who files every Yeti under Outdoor probably wants the next one there too. Only items this account can see count; the
 * sample collection, the bin, the item being edited and, while the Vault is locked, its items do not.
 */
export async function brandCategoryHistory(
  db: SQLiteDatabase,
  brand: string,
  excludeId?: string
): Promise<Partial<Record<AssetCategory, number>>> {
  const key = brand.trim().toLowerCase();
  if (key.length < 2) return {};
  const rows = await dbAll<{ category: string; total: number }>(
    db,
    `SELECT category, COUNT(*) AS total FROM assets a
     WHERE deleted_at IS NULL AND id NOT LIKE 'demo-%' AND id NOT LIKE 'seed-%' AND id != ?
       AND ${assetVisible()} AND LOWER(TRIM(brand)) = ?
       ${isVaultLocked() ? `AND NOT ${vaultItemSql('a')}` : ''}
     GROUP BY category`,
    [excludeId ?? '', key]
  );
  const counts: Partial<Record<AssetCategory, number>> = {};
  for (const row of rows) {
    if ((ASSET_CATEGORIES as readonly string[]).includes(row.category)) counts[row.category as AssetCategory] = row.total;
  }
  return counts;
}
