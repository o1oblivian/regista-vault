import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { createAssetWithStoredPhoto, listAssets } from '@/db/repositories/assets';
import { importKey, parseCollectionCsv, type ImportProblem } from '@/features/settings/collectionImport';
import { withTimeout } from '@/lib/with-timeout';

export interface ImportSummary {
  imported: number;
  /** Rows skipped because the same name, serial and purchase date is already in the collection. */
  duplicates: number;
  problems: ImportProblem[];
}

/** Adds every valid, not-yet-present row of a Regista spreadsheet to the collection. */
export async function importCollectionFromFile(db: SQLiteDatabase, fileUri: string): Promise<ImportSummary> {
  const text = await withTimeout(() => new File(fileUri).text(), 'import.read');
  const { items, problems } = parseCollectionCsv(text);

  const known = new Set((await listAssets(db)).map(importKey));
  let imported = 0;
  let duplicates = 0;

  for (const item of items) {
    const key = importKey({ name: item.name, serialNumber: item.serialNumber, purchaseDate: item.purchaseDate });
    if (known.has(key)) {
      duplicates += 1;
      continue;
    }
    await createAssetWithStoredPhoto(db, item, '');
    known.add(key);
    imported += 1;
  }

  return { imported, duplicates, problems };
}
