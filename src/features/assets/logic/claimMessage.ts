import { daysBetweenIso, formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

/** True when the warranty period has not ended as of `today` (ISO `YYYY-MM-DD`). Ending today still counts. */
export function isWarrantyActive(asset: Pick<Asset, 'warrantyEndDate'>, today: string): boolean {
  return daysBetweenIso(today, asset.warrantyEndDate) >= 0;
}

/**
 * A plain-text warranty claim request, ready to paste into an email or message to the retailer or
 * manufacturer. It states only what the owner has recorded and never asserts the claim is valid.
 */
export function buildWarrantyClaimMessage(
  asset: Asset,
  documents: readonly VaultDocument[],
  today: string
): string {
  const daysLeft = daysBetweenIso(today, asset.warrantyEndDate);
  const hasProof = Boolean(asset.receiptUrl) || documents.some((document) => document.kind === 'receipt');

  const coverage =
    daysLeft >= 0
      ? `ends ${formatShortDate(asset.warrantyEndDate)} (${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} remaining)`
      : `ended ${formatShortDate(asset.warrantyEndDate)}`;

  return [
    'Warranty claim request',
    '',
    `Product: ${asset.name}`,
    ...(asset.secondName?.trim() ? [`Also known as: ${asset.secondName.trim()}`] : []),
    `Brand and model: ${asset.brand}, ref. ${asset.modelNumber}`,
    `Serial number: ${asset.serialNumber ?? 'not recorded'}`,
    `Purchased: ${formatShortDate(asset.purchaseDate)} for ${formatMoney(asset.purchasePrice, asset.currency, true)} ${asset.currency}`,
    `Warranty${asset.warrantyProvider ? ` (${asset.warrantyProvider})` : ''}: ${coverage}`,
    `Proof of purchase: ${hasProof ? 'available, I can send it on request' : 'not on file'}`,
    '',
    'Fault description:',
    '',
  ].join('\n');
}
