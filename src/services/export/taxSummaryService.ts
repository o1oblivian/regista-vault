import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import { Platform } from 'react-native';

import { confirmExportPdf } from '@/features/export/previewExportPdf';
import { exportFileName, scopeLabel, type RecordScope } from '@/features/records/recordScope';
import { buildTaxSummaryCsv, type ClaimSummary } from '@/features/tax/claimSummary';
import { buildTaxSummaryHtml } from '@/features/tax/taxSummaryHtml';
import { todayIso } from '@/lib/dates';
import { withTimeout } from '@/lib/withTimeout';
import type { Asset } from '@/types/asset';

import { printHtml } from '../printHtml';
import { shareFile, sharePdf } from '../shareFile';

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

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

/**
 * Builds a PDF with the item schedule and a separate tax section, shows it for a zoomed check, then shares or
 * prints it. Nothing is uploaded and no link is created. Resolves true when the owner shared or printed it.
 */
export async function shareTaxSummaryPdf(
  schedule: readonly Asset[],
  summary: ClaimSummary,
  scope: RecordScope = 'all',
  period?: SummaryPeriod
): Promise<boolean> {
  const today = todayIso();
  const html = buildTaxSummaryHtml({
    schedule,
    summary,
    generatedOn: today,
    period: period?.dates,
    scopeLabel: scopeLabel({ scope, claimableOnly: false }),
  });
  // The web print module prints the open page and returns no file, so the schedule is previewed and printed from its own document.
  if (Platform.OS === 'web') {
    const choice = await confirmExportPdf({ title: 'Export & Tax Summary', html, canShare: false });
    if (choice === 'cancel') return false;
    await printHtml(html);
    return true;
  }
  const { uri, base64 } = await withTimeout(
    () => Print.printToFileAsync({ html, width: PAGE_WIDTH, height: PAGE_HEIGHT, base64: true }),
    'taxSummary.render'
  );
  const base = period ? `regista-tax-summary-${period.key}` : 'regista-tax-summary';
  const name = exportFileName(base, { scope, claimableOnly: false }, today, 'pdf');
  return sharePdf({
    uri,
    base64,
    fileName: name,
    mimeType: 'application/pdf',
    uti: 'com.adobe.pdf',
    dialogTitle: 'Regista tax summary (PDF)',
  });
}
