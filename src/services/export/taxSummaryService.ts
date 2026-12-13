import { File, Paths } from 'expo-file-system';

import { exportFileName, type RecordScope } from '@/features/records/recordScope';
import { buildTaxSummaryCsv, type ClaimSummary } from '@/features/tax/claimSummary';
import { todayIso } from '@/lib/dates';

import { shareFile } from '../shareFile';

/**
 * Writes the tax deductible / claimable summary as a CSV in the cache directory and opens the share sheet. The
 * scope the summary was built for (All, Work / Business or School / Kids) is part of the file name.
 */
export async function shareTaxSummaryCsv(summary: ClaimSummary, scope: RecordScope = 'all'): Promise<void> {
  const today = todayIso();
  const name = exportFileName('regista-tax-summary', { scope, claimableOnly: false }, today);
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(buildTaxSummaryCsv(summary, today));
  await shareFile({
    uri: file.uri,
    fileName: name,
    mimeType: 'text/csv',
    uti: 'public.comma-separated-values-text',
    dialogTitle: 'Regista tax summary (CSV)',
  });
}
