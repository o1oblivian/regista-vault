import { formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

import { productTitleOnce } from './ledgerLine';
import { matchRetailer, SUPPORT_EMAIL_SPEC } from './retailers';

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

function savedSupportEmail(specs: Asset['specs'] | undefined): string | undefined {
  if (!specs) return undefined;
  const key = Object.keys(specs).find((name) => name.trim().toLowerCase() === SUPPORT_EMAIL_SPEC.toLowerCase());
  const value = key ? specs[key].trim() : '';
  if (!value || !EMAIL.test(value)) return undefined;
  return value;
}

/**
 * Where a fault report is addressed. An address the owner typed wins, then the support address
 * saved with the shop, then a published address for that shop, then the brand.
 */
export function claimRecipients(asset: { store?: string; brand: string; specs?: Asset['specs'] }): string[] {
  const recorded = storeEmail(asset.store);
  if (recorded) return [recorded];
  const saved = savedSupportEmail(asset.specs);
  if (saved) return [saved];
  const shop = matchRetailer(asset.store ?? '');
  if (shop?.email) return [shop.email];
  const brand = brandSupportEmail(asset.brand);
  return brand ? [brand] : [];
}

function paid(asset: Asset): { amount: number; currency: string } {
  if (asset.originalPrice !== undefined && asset.originalCurrency) {
    return { amount: asset.originalPrice, currency: asset.originalCurrency };
  }
  return { amount: asset.purchasePrice, currency: asset.currency };
}

export interface ClaimLetterOptions {
  /** A receipt file will actually be handed to the mail or share sheet. */
  receiptAttached?: boolean;
  /** A warranty-card file will actually be handed to the mail or share sheet. */
  warrantyAttached?: boolean;
}

/**
 * The warranty claim email, ready for the mail composer. It states only what the owner recorded and leaves
 * the fault for them to write. The sign-off uses the account name when one is set, and leaves it off otherwise.
 * Nothing is sent until they press send.
 */
export function buildClaimEmail(
  asset: Asset,
  ownerName: string | undefined,
  options: ClaimLetterOptions = {}
): ClaimEmail {
  const product = productTitleOnce(asset.brand, asset.name);
  const model = asset.modelNumber.trim() || 'not recorded';
  const serial = asset.serialNumber?.trim() || 'not recorded';
  const price = paid(asset);
  const signed = ownerName?.trim() ?? '';

  const body = [
    'Hello Support Team,',
    '',
    `I am submitting a warranty claim for the following item purchased on ${formatShortDate(asset.purchaseDate)}:`,
    `- Product: ${product}`,
    ...(asset.secondName?.trim() ? [`- Also known as: ${asset.secondName.trim()}`] : []),
    `- Model: ${model}`,
    `- Serial Number: ${serial}`,
    `- Price Paid: ${formatMoney(price.amount, price.currency, true)} ${price.currency}`,
    '',
    'Fault Description:',
    '[Please describe the fault here]',
    '',
    options.receiptAttached
      ? 'Attached is my proof of purchase / receipt.'
      : 'Proof of purchase is not attached.',
    ...(options.warrantyAttached ? ['The warranty card is attached.'] : []),
    '',
    'Kind regards,',
    ...(signed === '' ? [] : [signed]),
  ].join('\n');

  return {
    recipients: claimRecipients(asset),
    subject: `Warranty Claim: ${product} - S/N: ${serial}`.replace(/ +/g, ' ').trim(),
    body,
  };
}

export interface ClaimFile {
  uri: string;
  kind: 'receipt' | 'warranty';
}

function localFile(uri: string | undefined): string | undefined {
  const value = uri?.trim() ?? '';
  return value.startsWith('file:') || value.startsWith('content:') ? value : undefined;
}

/** Receipt and warranty files saved on this phone, each path once, receipts first. Remote links are left out. */
export function claimFiles(asset: Asset, documents: readonly VaultDocument[]): ClaimFile[] {
  const seen = new Set<string>();
  const files: ClaimFile[] = [];
  const add = (kind: ClaimFile['kind'], uri: string | undefined) => {
    const local = localFile(uri);
    if (!local || seen.has(local)) return;
    seen.add(local);
    files.push({ uri: local, kind });
  };

  add('receipt', asset.receiptUrl);
  for (const document of documents) {
    if (document.assetId !== undefined && document.assetId !== asset.id) continue;
    if (document.kind === 'receipt' || document.kind === 'warranty') add(document.kind, document.fileUri);
  }
  return [...files.filter((file) => file.kind === 'receipt'), ...files.filter((file) => file.kind === 'warranty')];
}
