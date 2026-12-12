import { numberForPlate, type PlateField } from '@/features/catalog/online/labelText';
import { withQrDisplayName } from '@/features/catalog/online/qrPayload';

/**
 * The one number a pin copies into its field.
 *
 * A printed label is read first. Otherwise the barcode or QR is read the same way Add item reads a code,
 * and only this field's number is kept. A code that is a single number is copied into the field the pin was on.
 */
export function numberFromScan(code: string, label: string | undefined, field: PlateField): string | undefined {
  const printed = label?.trim() ?? '';
  if (printed !== '') {
    const fromLabel = numberForPlate(printed, field);
    if (fromLabel) return fromLabel;
    // The label named the other number and not this one. The barcode beside it is not this field.
    const other: PlateField = field === 'model' ? 'serial' : 'model';
    if (numberForPlate(printed, other)) return undefined;
  }
  const text = code.trim();
  if (text === '') return undefined;
  const named = withQrDisplayName(text, {} as { modelNumber?: string; serialNumber?: string });
  if (field === 'model' && named.modelNumber) return named.modelNumber;
  if (field === 'serial' && named.serialNumber) return named.serialNumber;
  return numberForPlate(text, field);
}
