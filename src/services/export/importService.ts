import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { createAssetWithStoredPhoto, listAssets } from '@/db/repositories/assets';
import { countStarterItems } from '@/db/repositories/starterItems';
import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { categoryAllowed, ledgerForTier } from '@/domain/account/accountType';
import { importKey, parseCollectionCsv, type ImportProblem } from '@/features/settings/collectionImport';
import { readHouseholdTier } from '@/features/subscription/householdEntitlementStore';
import { itemLimitApplies } from '@/features/subscription/planChoiceMode';
import { itemRoom } from '@/features/subscription/planGate';
import { withTimeout } from '@/lib/withTimeout';

export interface ImportSummary {
  imported: number;
  /** Rows skipped because the same name, serial and purchase date is already in the collection. */
  duplicates: number;
  /** Rows left out because the free items ran out and there is no plan. They are still in the file. */
  skippedForPlan: number;
  problems: ImportProblem[];
}

/**
 * Adds every valid, not-yet-present row of a Regista spreadsheet to the collection, up to the free items when there
 * is no plan: an import is no way round the limit that saving one item is held to.
 */
export async function importCollectionFromFile(
  db: SQLiteDatabase,
  fileUri: string,
  ownerId: string
): Promise<ImportSummary> {
  const text = await withTimeout(() => new File(fileUri).text(), 'import.read');
  const { items, problems } = parseCollectionCsv(text);

  const tierId = readHouseholdTier(ownerId) ?? (await getActiveSubscription(db, ownerId))?.tierId;
  const ledger = ledgerForTier(tierId);
  const known = new Set((await listAssets(db)).map(importKey));
  let room = itemRoom({ hasPlan: tierId !== undefined, limitApplies: itemLimitApplies(), itemCount: await countStarterItems(db) });
  let imported = 0;
  let duplicates = 0;
  let skippedForPlan = 0;

  for (const item of items) {
    const key = importKey({ name: item.name, serialNumber: item.serialNumber, purchaseDate: item.purchaseDate });
    if (!categoryAllowed(ledger, item.category, '')) {
      problems.push({
        row: 0,
        message: `"${item.name}" uses a category from the other plan, so it was not imported.`,
      });
      continue;
    }
    if (known.has(key)) {
      duplicates += 1;
      continue;
    }
    if (room <= 0) {
      skippedForPlan += 1;
      continue;
    }
    await createAssetWithStoredPhoto(db, item, '');
    known.add(key);
    room -= 1;
    imported += 1;
  }

  return { imported, duplicates, skippedForPlan, problems };
}
