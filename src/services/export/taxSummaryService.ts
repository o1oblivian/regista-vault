import { File, Paths } from 'expo-file-system';

import { exportFileName, type RecordScope } from '@/features/records/recordScope';
import { buildTaxSummaryCsv, type ClaimSummary } from '@/features/tax/claimSummary';
import { todayIso } from '@/lib/dates';

import { shareFile } from '../shareFile';

/** A tax year the summary was narrowed to: its key for the file name, and the dates the file says it covers. */
export interface SummaryPeriod {
  key: string;
  dates: string;
}

/**
 * Writes the tax deductible / claimable summary as a CSV in the cache directory and opens the share sheet. The
 * scope the summary was built for (All, Work / Business or School / Kids) and the tax year, when one was chosen,
 * are part of the file name.
 */
export async function shareTaxSummaryCsv(summary: ClaimSummary, scope: RecordScope = 'all', period?: SummaryPeriod): Promise<void> {
  const today = todayIso();
  const base = period ? `regista-tax-summary-${period.key}` : 'regista-tax-summary';
  const name = exportFileName(base, { scope, claimableOnly: false }, today);
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(buildTaxSummaryCsv(summary, today, period?.dates));
  await shareFile({
    uri: file.uri,
    fileName: name,
    mimeType: 'text/csv',
    uti: 'public.comma-separated-values-text',
    dialogTitle: 'Regista tax summary (CSV)',
  });
}
