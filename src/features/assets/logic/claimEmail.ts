import { daysBetweenIso, formatShortDate } from '@/lib/dates';
import type { Asset } from '@/types/asset';

export interface ClaimEmail {
  recipients: string[];
  subject: string;
  body: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The warranty provider as a recipient, only when what was recorded really is an email address. */
export function providerRecipients(provider: string | undefined): string[] {
  const trimmed = provider?.trim() ?? '';
  return EMAIL.test(trimmed) ? [trimmed] : [];
}

/**
 * The warranty claim email, ready for the mail composer. It states only what the owner recorded, leaves the
 * fault description for them to write, and never asserts that the claim is valid.
 */
export function buildClaimEmail(asset: Asset, ownerName: string | undefined, today: string): ClaimEmail {
  const serial = asset.serialNumber?.trim() || 'not recorded';
  const stillCovered = daysBetweenIso(today, asset.warrantyEndDate) >= 0;
  const status = `${stillCovered ? 'Valid until' : 'Expired on'} ${formatShortDate(asset.warrantyEndDate)}`;

  const body = [
    'Dear Customer Support,',
    '',
    'I am submitting a formal warranty service claim for the following item:',
    `- Product: ${asset.brand} ${asset.modelNumber}`.trimEnd(),
    `- Serial Number: ${serial}`,
    `- Date of Purchase: ${formatShortDate(asset.purchaseDate)}`,
    `- Retailer / Supplier: ${asset.store?.trim() || 'not recorded'}`,
    `- Warranty Status: ${status}`,
    '',
    'Issue Description:',
    '[Please describe the issue or malfunction here]',
    '',
    'I have attached the original tax invoice/receipt and physical warranty card to this email as proof of purchase and warranty entitlement.',
    '',
    'Kind regards,',
    ownerName?.trim() || '[Your name]',
  ].join('\n');

  return {
    recipients: providerRecipients(asset.warrantyProvider),
    subject: `Warranty Claim: ${asset.brand} ${asset.modelNumber} - Serial #${serial}`,
    body,
  };
}
