import { formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

export interface ClaimEmail {
  recipients: string[];
  subject: string;
  body: string;
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;

/** An address the owner typed for the shop, when the Store field actually contains one. */
function storeEmail(store: string | undefined): string | undefined {
  const found = store?.match(EMAIL)?.[0];
  return found && !found.startsWith('.') ? found : undefined;
}

/** `support@ninja.com` from a brand, so the mail app has somewhere to start when no shop address was saved. */
export function brandSupportEmail(brand: string): string | undefined {
  const label = brand
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .find((part) => part.length > 1);
  return label ? `support@${label}.com` : undefined;
}

/** The shop address when one was recorded, otherwise the brand's support address. */
export function claimRecipients(asset: Pick<Asset, 'store' | 'brand'>): string[] {
  const recorded = storeEmail(asset.store);
  if (recorded) return [recorded];
  const brand = brandSupportEmail(asset.brand);
  return brand ? [brand] : [];
}

function paid(asset: Asset): { amount: number; currency: string } {
  if (asset.originalPrice !== undefined && asset.originalCurrency) {
    return { amount: asset.originalPrice, currency: asset.originalCurrency };
  }
  return { amount: asset.purchasePrice, currency: asset.currency };
}

/**
 * The warranty claim email, ready for the mail composer. It states only what the owner recorded and leaves
 * the fault for them to write. Nothing is sent until they press send.
 */
export function buildClaimEmail(asset: Asset, ownerName: string | undefined): ClaimEmail {
  const brand = asset.brand.trim();
  const name = asset.name.trim();
  const model = asset.modelNumber.trim() || 'not recorded';
  const serial = asset.serialNumber?.trim() || 'not recorded';
  const price = paid(asset);

  const body = [
    'Hello Support Team,',
    '',
    `I am submitting a warranty claim for the following item purchased on ${formatShortDate(asset.purchaseDate)}:`,
    `- Product: ${brand} ${name}`.trimEnd(),
    `- Model: ${model}`,
    `- Serial Number: ${serial}`,
    `- Price Paid: ${formatMoney(price.amount, price.currency, true)} ${price.currency}`,
    '',
    'Fault Description:',
    '[Please describe the fault here]',
    '',
    'Attached is my proof of purchase / receipt.',
    '',
    'Kind regards,',
    ownerName?.trim() || '[User Name]',
  ].join('\n');

  return {
    recipients: claimRecipients(asset),
    subject: `Warranty Claim: ${brand} ${name} - S/N: ${serial}`.replace(/ +/g, ' ').trim(),
    body,
  };
}

/** The receipt on the item, and any receipt filed against it, each once. Warranty cards stay out. */
export function receiptAttachmentUris(asset: Asset, documents: readonly VaultDocument[]): string[] {
  const uris = new Set<string>();
  if (asset.receiptUrl) uris.add(asset.receiptUrl);
  for (const document of documents) {
    if (document.assetId === asset.id && document.kind === 'receipt') uris.add(document.fileUri);
  }
  return [...uris].filter((uri) => uri.startsWith('file:'));
}
