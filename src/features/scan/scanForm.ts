/**
 * Hands a resolved scan to the item form: the route params for a new item and the updates for one already open.
 */

import { applyDraft, type AddDraft } from '@/features/add/draft';
import type { AssetFormValues } from '@/features/assets/form/formValues';
import { guardBrand, guardSpecs } from '@/features/capture/autofill/fieldGuards';
import { flat } from '@/features/capture/autofill/itemFacts';
import { plateFacts } from '@/features/capture/autofill/plateFacts';

import { type ResolvedScan } from './scanTypes';

function sameText(current: string, incoming: string | undefined): boolean {
  const left = current.trim().toLowerCase();
  const right = incoming?.trim().toLowerCase() ?? '';
  return left !== '' && left === right;
}

const MAX_SCAN_SOURCE = 2000;
const MAX_LABEL_PARAM = 1500;

/**
 * The scan with only what the form may take. The serial number has to be printed, and labelled as one, on the label
 * that was read with the code. A serial that only the code carried is kept as a "Label code" spec, so it is not lost.
 * A shop is not a brand, and a rating that does not read as one is dropped.
 */
export function guardScan(scan: ResolvedScan, source: string, labelText = ''): ResolvedScan {
  const serialNumber = plateFacts(labelText).serialNumber;
  const specs = guardSpecs(scan.specs);
  const claimed = scan.serialNumber?.trim() ?? '';
  const code = source.trim();
  // With no code to look up, the claimed serial is itself what was printed as bars. A page's serial is in neither.
  const carried = claimed !== '' && (code === '' || flat(code).includes(flat(claimed)));
  const kept = specs.some((row) => row.key.toLowerCase() === 'label code' || flat(row.value) === flat(claimed));
  if (carried && !kept && flat(claimed) !== flat(serialNumber ?? '')) specs.push({ key: 'Label code', value: claimed });
  const url = /^https?:\/\//i.test(code) ? code : scan.specs.find((row) => row.key === 'Source')?.value;
  return { ...scan, serialNumber, specs, brand: guardBrand(scan.brand, { url, name: scan.name }) };
}

/**
 * Route params for a new item, including the raw scan, and the label text read in the same scan, so a lookup can
 * finish after the form is open.
 */
export function paramsForNewItem(scan: ResolvedScan, source: string, labelText?: string): Record<string, string> {
  const params = scanFormParams(guardScan(scan, source, labelText));
  const raw = source.trim();
  if (raw) params.scanSource = raw.slice(0, MAX_SCAN_SOURCE);
  const label = labelText?.trim() ?? '';
  if (label) params.labelText = label.slice(0, MAX_LABEL_PARAM);
  return params;
}

/** Route params for `/asset/new`. Blank fields are left out so the form keeps its own empty defaults. */
export function scanFormParams(scan: ResolvedScan): Record<string, string> {
  const params: Record<string, string> = {};
  if (scan.name) params.name = scan.name;
  if (scan.brand) params.brand = scan.brand;
  if (scan.modelNumber) params.modelNumber = scan.modelNumber;
  if (scan.serialNumber) params.serialNumber = scan.serialNumber;
  if (scan.category) params.category = scan.category;
  if (scan.purchaseDate) params.purchaseDate = scan.purchaseDate;
  if (scan.warrantyMonths) params.warrantyMonths = String(scan.warrantyMonths);
  if (scan.notes) params.notes = scan.notes;
  if (scan.price) params.price = scan.price;
  if (scan.photo) params.photo = scan.photo;
  if (scan.specs.length > 0) params.specsJson = JSON.stringify(scan.specs);
  return params;
}

function draftFromScan(scan: ResolvedScan): AddDraft {
  return {
    name: scan.name,
    brand: scan.brand,
    modelNumber: scan.modelNumber,
    category: scan.category,
    purchaseDate: scan.purchaseDate,
    warrantyMonths: scan.warrantyMonths ? String(scan.warrantyMonths) : undefined,
    notes: scan.notes,
    price: scan.price,
    photo: scan.photo,
    specsJson: scan.specs.length > 0 ? JSON.stringify(scan.specs) : undefined,
  };
}

/** A photo the person took stays. A previous lookup image is replaced, or cleared when this scan has none. */
function photoDraft(current: string, incoming: string | undefined): string | undefined {
  const cur = current.trim();
  if (/^(file|content|ph|assets-library):/i.test(cur)) return undefined;
  if (incoming) return incoming;
  if (/^https?:\/\//i.test(cur)) return '';
  return undefined;
}

/**
 * Fills empty form fields from a scan. A name, brand, model, serial or note the person already
 * typed stays as they left it. Specs are added beside existing ones, never replaced with guesses.
 */
export function applyResolvedScan(base: AssetFormValues, scan: ResolvedScan): AssetFormValues {
  const composed = [scan.brand, scan.modelNumber].filter(Boolean).join(' ');
  // The model code, or a name read off the label before any catalog agreed with it, is only a stand-in. A real
  // product name may replace it; a name the person typed stays.
  const nameIsSeed =
    !base.name.trim() ||
    sameText(base.name, scan.modelNumber) ||
    sameText(base.name, composed) ||
    Boolean(scan.labelNames?.some((labelName) => sameText(base.name, labelName)));
  const next = applyDraft(base, {
    ...draftFromScan(scan),
    name: nameIsSeed ? scan.name : undefined,
    brand: base.brand.trim() ? undefined : scan.brand,
    modelNumber: base.modelNumber.trim() ? undefined : scan.modelNumber,
    category: base.category === '' ? scan.category : undefined,
    purchaseDate: base.purchaseDate.trim() ? undefined : scan.purchaseDate,
    warrantyMonths: base.warrantyEndDate.trim()
      ? undefined
      : scan.warrantyMonths
        ? String(scan.warrantyMonths)
        : undefined,
    notes: base.serviceNotes.trim() ? undefined : scan.notes,
    price: base.purchasePrice.trim() ? undefined : scan.price,
    photo: photoDraft(base.photoUri, scan.photo),
  });
  const currentSerial = base.serialNumber.trim();
  const barcode = scan.specs.find((row) => row.key.toLowerCase() === 'barcode')?.value ?? '';
  const currentIsBarcode = barcode !== '' && currentSerial.replace(/\D/g, '') === barcode.replace(/\D/g, '');
  // A barcode that landed in the serial field is not a serial. The label's serial or batch replaces it.
  const serialNumber =
    !currentSerial || currentIsBarcode ? (scan.serialNumber?.trim() || (currentIsBarcode ? '' : currentSerial)) : currentSerial;
  return {
    ...next,
    serialNumber,
    warrantyEndDate:
      base.purchaseDate.trim() || base.warrantyEndDate.trim()
        ? base.warrantyEndDate
        : scan.warrantyMonths || scan.purchaseDate
          ? next.warrantyEndDate
          : base.warrantyEndDate,
  };
}
