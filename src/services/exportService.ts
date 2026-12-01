import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { listAssets } from '@/db/repositories/assets';
import { buildCollectionCsv } from '@/features/settings/collectionCsv';
import { todayIso } from '@/lib/dates';

import { shareFile } from './shareFile';

/**
 * Writes the whole collection to a CSV in the cache directory and opens the share sheet.
 * Returns how many items were exported (0 means nothing was written or shared).
 */
export async function shareCollectionCsv(db: SQLiteDatabase): Promise<number> {
  const assets = await listAssets(db);
  if (assets.length === 0) return 0;

  const file = new File(Paths.cache, `regista-collection-${todayIso()}.csv`);
  file.create({ overwrite: true });
  await file.write(buildCollectionCsv(assets));

  await shareFile({
    uri: file.uri,
    fileName: file.name,
    mimeType: 'text/csv',
    uti: 'public.comma-separated-values-text',
    dialogTitle: 'Regista collection',
  });
  return assets.length;
}
