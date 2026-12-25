import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { listAssets } from '@/db/repositories/assets';
import { getBusinessName } from '@/db/repositories/preferences';
import { isVaultLocked } from '@/db/vaultSession';
import { isSampleId } from '@/domain/assets/sampleItems';
import { visibleItems } from '@/domain/vault/vaultPrivacy';
import { WHOLE_COLLECTION, exportFileName, scopeAssets, scopeFileTag, scopeLabel, type ScopeFilter } from '@/features/records/recordScope';
import { buildCollectionCsv } from '@/features/settings/collectionCsv';
import { todayIso } from '@/lib/dates';

import { shareFile } from '../shareFile';

/**
 * Writes the collection, or the part of it the filter covers (Work / Business, School / Kids, claimable only), to
 * a CSV in the cache directory and opens the share sheet.
 * Vault items are left out while the Vault is locked.
 * Returns how many items were exported (0 means nothing was written or shared).
 */
export async function shareCollectionCsv(db: SQLiteDatabase, filter: ScopeFilter = WHOLE_COLLECTION): Promise<number> {
  // Sample items are not the owner's records, so they are never in a spreadsheet they hand to someone else.
  const assets = scopeAssets(visibleItems(await listAssets(db), isVaultLocked()).filter((asset) => !isSampleId(asset.id)), filter);
  if (assets.length === 0) return 0;

  const businessName = await getBusinessName(db).catch(() => '');
  const file = new File(Paths.cache, exportFileName('regista-collection', filter, todayIso()));
  file.create({ overwrite: true });
  await file.write(buildCollectionCsv(assets, businessName));

  await shareFile({
    uri: file.uri,
    fileName: file.name,
    mimeType: 'text/csv',
    uti: 'public.comma-separated-values-text',
    dialogTitle: scopeFileTag(filter) === '' ? 'Regista collection' : `Regista collection · ${scopeLabel(filter)}`,
  });
  return assets.length;
}
