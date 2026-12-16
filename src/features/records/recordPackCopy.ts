/** Who the record pack is being prepared for. The records are the same. The cover sentence is not. */
export type RecordPackAudience = 'insurer' | 'buyer';

export function recordPackKicker(): string {
  return 'REGISTA RECORD PACK';
}

export function recordPackPurpose(
  audience: RecordPackAudience,
  options?: { commercial?: boolean; businessName?: string }
): string {
  if (audience === 'buyer') {
    return 'For a buyer. What was bought, the serial, the photos and the service history, as recorded on this phone.';
  }
  if (options?.commercial) {
    const who = options.businessName?.trim() ? options.businessName.trim() : 'this business';
    return `For an insurer. The equipment, the serial, the invoice, the photos and the service, calibration and inspection history, as recorded for ${who}.`;
  }
  return 'For an insurer. The purchase, the serial, the photos, the receipts and the service history, as recorded on this phone.';
}

export function recordPackAttestation(audience: RecordPackAudience): string {
  return audience === 'buyer'
    ? 'Prepared to show a buyer the records on this phone. It is not proof of ownership and not a price the item will sell for.'
    : 'Prepared for an insurance claim from the records on this phone. It is not an independent valuation, appraisal or proof of ownership.';
}

export function recordPackShareTitle(audience: RecordPackAudience): string {
  return audience === 'buyer' ? 'Record pack for a buyer' : 'Record pack for an insurer';
}

/** The line under the claim PDF on the screen that opens after a new item is saved. */
export function claimPackSetupNote(): string {
  return 'Free, on this phone, with no account. A PDF for an insurer: the purchase, the receipt, the warranty and the service history.';
}

/** A file name the share sheet can show. The item name is kept, with characters a file name cannot use removed. */
export function recordPackFileName(name: string): string {
  const safe = name
    .trim()
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${safe === '' ? 'item' : safe}-record-pack.pdf`;
}
