import { File, Paths } from 'expo-file-system';

import { buildTaxSummaryCsv, type ClaimSummary } from '@/features/tax/claimSummary';
import { todayIso } from '@/lib/dates';

import { shareFile } from './shareFile';

/** Writes the tax deductible / claimable summary as a CSV in the cache directory and opens the share sheet. */
export async function shareTaxSummaryCsv(summary: ClaimSummary): Promise<void> {
  const today = todayIso();
  const name = `regista-tax-summary-${today}.csv`;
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
