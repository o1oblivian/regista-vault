import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import type { SQLiteDatabase } from 'expo-sqlite';

import { lastServiceDates } from '@/db/repositories/maintenance';
import { getBusinessName } from '@/db/repositories/preferences';
import { buildAccountantScheduleCsv, type ScheduleItem } from '@/features/records/pack/accountantSchedule';
import { buildPackCsv } from '@/features/records/pack/packCsv';
import { buildPackHtml } from '@/features/records/pack/packHtml';
import { exportFileName, type RecordScope } from '@/features/records/recordScope';
import {
  receiptRefsFor,
  sortForPack,
  summarisePack,
  type PackItem,
  type PackReceipt,
  type PackSummary,
  type ReceiptRef,
} from '@/features/records/pack/packItems';
import { todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { isFileOnDevice } from '@/lib/mediaStorage';
import { withTimeout } from '@/lib/withTimeout';
import type { Asset, VaultDocument } from '@/types/asset';

import { imageMimeType } from '../dossier/format';
import { fingerprintFile } from '../dossier/hashing';
import { shareFile } from '../shareFile';

/** A4 in CSS pixels at 72 PPI, the unit `expo-print` uses. */
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

export interface RecordsPack {
  items: PackItem[];
  summary: PackSummary;
}

/** Reads one receipt image at full resolution as a data URI. A non-image gives null; an image that cannot be read gives null and why. */
async function readReceiptImage(ref: ReceiptRef): Promise<Pick<PackReceipt, 'dataUri' | 'missing' | 'readError'>> {
  if (!isFileOnDevice(ref.fileUri)) return { dataUri: null, missing: true, readError: 'The file is no longer on this device.' };
  if (ref.kind !== 'image') return { dataUri: null };
  try {
    const file = new File(ref.fileUri);
    const base64 = await withTimeout(() => file.base64(), 'recordsPack.readReceipt');
    return { dataUri: `data:${imageMimeType(file.uri)};base64,${base64}` };
  } catch (error) {
    console.warn('Could not read a receipt for the records pack', error);
    return { dataUri: null, readError: errorMessage(error) };
  }
}

/**
 * Gathers the chosen items with their receipts, oldest purchase first. Receipt images are read one at a time so
 * a large selection does not hold every photo in memory twice.
 */
export async function collectRecordsPack(
  assets: readonly Asset[],
  documents: readonly VaultDocument[]
): Promise<RecordsPack> {
  const items: PackItem[] = [];
  for (const asset of sortForPack(assets.map((a) => ({ asset: a })))) {
    const receipts: PackReceipt[] = [];
    for (const ref of receiptRefsFor(asset.asset, documents)) {
      receipts.push({ ...ref, ...(await readReceiptImage(ref)) });
    }
    items.push({ asset: asset.asset, receipts });
  }
  return { items, summary: summarisePack(items) };
}

/** Builds the pack as a PDF in the cache directory. Receipts are embedded, so this can take a few seconds. */
async function renderPackPdf(pack: RecordsPack, preparedFor?: string): Promise<string> {
  const html = buildPackHtml({ items: pack.items, generatedAt: new Date(), preparedFor: preparedFor?.trim() || undefined });
  const { uri } = await withTimeout(
    () => Print.printToFileAsync({ html, width: PAGE_WIDTH, height: PAGE_HEIGHT }),
    'recordsPack.render'
  );
  return uri;
}

/** A closed print window is the owner changing their mind, not an error worth an alert. */
const PRINT_DISMISSED = /cancel|dismiss|did not (start|complete)|not (start|complete)/i;

/**
 * Builds the PDF, then opens the system print and preview sheet on the finished file so the owner can page
 * through the schedule and every receipt, zoom in, and only then print, save as PDF or share from there.
 * Resolves quietly when the sheet is closed without printing.
 */
export async function previewRecordsPackPdf(pack: RecordsPack, preparedFor?: string): Promise<void> {
  const uri = await renderPackPdf(pack, preparedFor);
  try {
    await Print.printAsync({ uri });
  } catch (error) {
    if (error instanceof Error && PRINT_DISMISSED.test(error.message)) return;
    throw error;
  }
}

/** Writes the CSV pack to the cache directory and opens the share sheet. The file is named for the records it holds. */
export async function shareRecordsPackCsv(pack: RecordsPack, scope: RecordScope = 'all'): Promise<void> {
  const name = packFileName('regista-records-pack', scope);
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(buildPackCsv(pack.items));
  await shareFile({
    uri: file.uri,
    fileName: name,
    mimeType: 'text/csv',
    uti: 'public.comma-separated-values-text',
    dialogTitle: 'Regista records pack (CSV)',
  });
}

function fileNameOf(uri: string): string {
  return decodeURIComponent(uri.split('?')[0]?.split('/').pop() ?? uri);
}

/** `regista-records-pack-school-2026-12-13.csv`: the records the pack was built from are part of its name. */
function packFileName(base: string, scope: RecordScope): string {
  return exportFileName(base, { scope, claimableOnly: false }, todayIso());
}

/**
 * Builds the editable accountant schedule (CSV) for the chosen items and opens the system share sheet, so it can
 * go straight to Excel, Sheets, Numbers or an email. Each receipt is listed by file name and SHA-256.
 */
export async function shareAccountantSchedule(
  assets: readonly Asset[],
  documents: readonly VaultDocument[],
  db?: SQLiteDatabase,
  scope: RecordScope = 'all'
): Promise<void> {
  // The service dates are a convenience column. If they cannot be read the schedule still exports without them.
  const lastService = db
    ? await lastServiceDates(db, assets.map((asset) => asset.id)).catch(() => new Map<string, string>())
    : new Map<string, string>();
  const items: ScheduleItem[] = [];
  for (const asset of assets) {
    const receipts = [];
    for (const ref of receiptRefsFor(asset, documents)) {
      receipts.push({
        fileName: fileNameOf(ref.fileUri),
        sha256: isFileOnDevice(ref.fileUri) ? await fingerprintFile(ref.fileUri) : null,
      });
    }
    items.push({ asset, receipts, lastServiceDate: lastService.get(asset.id) });
  }
  const name = packFileName('regista-accountant-schedule', scope);
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  const businessName = db ? await getBusinessName(db).catch(() => '') : '';
  await file.write(buildAccountantScheduleCsv(items, businessName));
  await shareFile({
    uri: file.uri,
    fileName: name,
    mimeType: 'text/csv',
    uti: 'public.comma-separated-values-text',
    dialogTitle: 'Regista accountant schedule',
  });
}