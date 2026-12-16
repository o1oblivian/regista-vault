import type { ExtractedFields } from '@/features/capture/extract/parseDocumentText';
import { detectCategoryFromText } from '@/features/catalog/logic/specHeuristics';
import { findKnownWarranty } from '@/features/catalog/online/knownWarranties';
import { typeFromWords } from '@/features/registry/registry';
import { formatShortDate } from '@/lib/dates';

/** What a receipt read can hand to the item form. Every field is optional. */
export interface ReceiptFacts {
  store?: string;
  purchaseDate?: string;
  /** Whole currency units, as the price field expects them: `549` or `49.91`. */
  price?: string;
  gst?: string;
  /** `included` when the tax is inside the price, `extra` when it is on top, `hidden` when the receipt leaves it off. */
  priceTax?: 'included' | 'extra' | 'hidden';
  brand?: string;
  modelNumber?: string;
  serialNumber?: string;
  /** The product named on the receipt. The shop is `store`, and is never used as this. */
  itemName?: string;
}

/** Fields the item form can take straight from a receipt, including the name and the kind of thing. */
export interface ReceiptItemDraft extends ReceiptFacts {
  name?: string;
  category?: string;
  /** Registry type id, such as `blender`. */
  type?: string;
  warrantyMonths?: string;
}

export type ReceiptKind = 'image' | 'pdf';
export type ReceiptPhase = 'found' | 'none' | 'unavailable';

export interface ReceiptFactRow {
  label: string;
  value: string;
}

function moneyField(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

/** The fields a read actually found, in the shape the item form already accepts. */
export function factsFromExtraction(fields: ExtractedFields): ReceiptFacts {
  const facts: ReceiptFacts = {};
  if (fields.merchant) facts.store = fields.merchant;
  if (fields.purchaseDate) facts.purchaseDate = fields.purchaseDate;
  if (fields.price !== undefined && fields.price > 0) facts.price = moneyField(fields.price);
  if (fields.gst !== undefined && fields.gst > 0) facts.gst = moneyField(fields.gst);
  if (fields.priceTax) facts.priceTax = fields.priceTax;
  if (fields.brand) facts.brand = fields.brand;
  if (fields.modelNumber) facts.modelNumber = fields.modelNumber;
  if (fields.serialNumber) facts.serialNumber = fields.serialNumber;
  if (fields.itemName) facts.itemName = fields.itemName;
  return facts;
}

/** Text is enough when the amount paid and the product are there, and a tax the page mentions was not dropped. */
export function receiptTextIsEnough(facts: ReceiptFacts, text: string): boolean {
  if (!facts.price) return false;
  if (!facts.itemName && !facts.modelNumber) return false;
  if (!facts.gst && !facts.priceTax && /\b(?:gst|vat|sales\s+tax)\b/i.test(text)) return false;
  return true;
}

/** Keeps a field already read from the page text, and fills only the ones the picture still has. */
export function mergeReceiptFacts(primary: ReceiptFacts, fallback: ReceiptFacts): ReceiptFacts {
  const merged: ReceiptFacts = { ...fallback };
  (Object.keys(primary) as (keyof ReceiptFacts)[]).forEach((key) => {
    const value = primary[key];
    if (value === undefined || value === '') return;
    Object.assign(merged, { [key]: value });
  });
  return merged;
}

export function hasReceiptFacts(facts: ReceiptFacts): boolean {
  return Boolean(
    facts.store || facts.purchaseDate || facts.price || facts.gst || facts.brand || facts.modelNumber || facts.serialNumber || facts.itemName
  );
}

/** A name the owner can accept in one tap. The product line wins. A model code is only the fallback. */
export function suggestedItemName(facts: ReceiptFacts): string | undefined {
  const item = facts.itemName?.trim() ?? '';
  if (item !== '') return item;
  const name = [facts.brand, facts.modelNumber].filter(Boolean).join(' ').trim();
  return name === '' ? undefined : name;
}

/**
 * The name to keep. A blank field takes the product. A field that only repeats the shop does too,
 * so the item is not saved under the seller.
 */
export function nameFromReceipt(typed: string, facts: ReceiptFacts): string {
  const item = facts.itemName?.trim() ?? '';
  const current = typed.trim();
  if (item === '') return current;
  if (current === '') return item;
  const shop = facts.store?.trim().toLowerCase() ?? '';
  const folded = current.toLowerCase().replace(/\.(?:com\.au|co\.uk|com|net|org)\b.*$/i, '');
  if (shop !== '' && (folded === shop || folded.startsWith(`${shop} `))) return item;
  return current;
}

/** Category, type and warranty that follow the product name. The shop name does not choose them. */
export function itemDraftFromFacts(facts: ReceiptFacts, nameOverride?: string): ReceiptItemDraft {
  const name = nameOverride?.trim() || suggestedItemName(facts);
  const type = name ? typeFromWords(name) : undefined;
  const category = type?.category ?? (name ? detectCategoryFromText(name) : undefined);
  const known = name ? findKnownWarranty({ title: name, brand: facts.brand ?? '', model: facts.modelNumber ?? '' }) : null;
  const warrantyMonths = known ? String(known.months) : type && type.warrantyMonths > 0 ? String(type.warrantyMonths) : undefined;
  return {
    ...facts,
    ...(name ? { name } : {}),
    ...(category ? { category } : {}),
    ...(type ? { type: type.id } : {}),
    ...(warrantyMonths ? { warrantyMonths } : {}),
  };
}

/** The lines under the photo. A missing field is left off, rather than shown as a blank. */
export function receiptFactRows(facts: ReceiptFacts): ReceiptFactRow[] {
  const rows: ReceiptFactRow[] = [];
  if (facts.store) rows.push({ label: 'Store', value: facts.store });
  if (facts.purchaseDate) rows.push({ label: 'Date', value: formatShortDate(facts.purchaseDate) });
  if (facts.price) rows.push({ label: 'Total', value: `$${facts.price}` });
  if (facts.gst || facts.priceTax) {
    const status = facts.priceTax === 'included' ? 'included' : facts.priceTax === 'extra' ? 'on top' : facts.priceTax === 'hidden' ? 'not shown' : '';
    const amount = facts.gst ? `$${facts.gst}` : '';
    rows.push({ label: 'Tax', value: [amount, status].filter(Boolean).join(' · ') });
  }
  if (facts.modelNumber) rows.push({ label: 'Model', value: facts.modelNumber });
  if (facts.serialNumber) rows.push({ label: 'Serial', value: facts.serialNumber });
  return rows;
}

/** One sentence under the lines. It says what happened, and that the file is kept either way. */
export function receiptReadNote(kind: ReceiptKind, phase: ReceiptPhase): string {
  if (phase === 'found') return 'Read from the receipt. You can change any of it on the next screen.';
  if (phase === 'unavailable') return 'This phone cannot read a photo of a receipt. The photo stays attached. Type the store, date and total on the next screen.';
  if (kind === 'pdf') return 'The words in this PDF could not be read. The file stays attached. Type the store, date and total on the next screen.';
  return 'Nothing on this photo could be read. The photo stays attached. Type the store, date and total on the next screen.';
}
