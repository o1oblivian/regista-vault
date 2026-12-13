import { parseLabelText } from './label/labelText';
import type { ResolvedScan } from './scanTypes';

function squash(value: string | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Places a 1D code that is not a product number. A Code 128 or Code 39 label on an appliance box is almost always the
 * unit's serial, so it goes to Serial. It is never looked up as a product and never becomes the name. Two cases keep it
 * out of Serial:
 * - the label (or a catalog) already names it as the model, so the barcode is that model and Model has it;
 * - the label has a different serial, so the barcode is some other code, and it is kept as a spec instead.
 * A batch or purchase-order number that stood in for a missing serial is replaced: the barcode is more specific, and the
 * batch is still in the specs.
 */
export function withScanIdentifier(scan: ResolvedScan, identifier: string, labelText?: string): ResolvedScan {
  const code = identifier.trim();
  if (code === '') return scan;
  const key = squash(code);
  if (squash(scan.modelNumber) === key) return scan;
  if (squash(scan.serialNumber) === key) return scan;

  const batch = labelText && labelText.trim() !== '' ? parseLabelText(labelText).batch : undefined;
  const standIn = scan.serialNumber !== undefined && batch !== undefined && squash(scan.serialNumber) === squash(batch);
  if (scan.serialNumber && !standIn) {
    const specs = scan.specs.some((row) => row.key.toLowerCase() === 'label code') ? scan.specs : [...scan.specs, { key: 'Label code', value: code }];
    return { ...scan, specs };
  }
  return { ...scan, serialNumber: code };
}
