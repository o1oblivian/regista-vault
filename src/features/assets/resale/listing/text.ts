/**
 * Wording shared by every marketplace listing: the headline, the money line and the description built from what the app knows.
 */

import { type ListingItem } from './platforms';

export function optionLabel<T extends string>(options: readonly { value: T; label: string }[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? '';
}

function joinUnique(parts: readonly string[]): string {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const part of parts) {
    for (const word of part.trim().split(/\s+/)) {
      if (!word) continue;
      const key = word.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      words.push(word);
    }
  }
  return words.join(' ');
}

/** Brand, the item name, and the model, without repeating a word. */
export function listingHeadline(item: Pick<ListingItem, 'brand' | 'name' | 'modelNumber'>): string {
  return joinUnique([item.brand, item.name, item.modelNumber]);
}

function boughtYear(purchaseDate: string): string {
  return /^\d{4}/.test(purchaseDate) ? purchaseDate.slice(0, 4) : '';
}

export function moneyLine(price: string, currency: string, prefix = ''): string {
  const amount = price.trim();
  if (!amount || Number(amount) <= 0) return '';
  return `${prefix}$${amount} ${currency}`.trim();
}

export function block(lines: readonly string[], description: string): string {
  const head = lines.filter(Boolean).join('\n');
  const body = description.trim();
  if (!head) return body;
  if (!body) return head;
  return `${head}\n\n${body}`;
}

/** Facts about the item as a bulleted description. Receipts and room names stay out. */
export function bulletDescription(item: ListingItem): string {
  const year = boughtYear(item.purchaseDate);
  const lines = [
    item.name.trim(),
    item.secondName?.trim() ?? '',
    item.brand.trim() ? `Brand: ${item.brand.trim()}` : '',
    item.modelNumber.trim() ? `Model: ${item.modelNumber.trim()}` : '',
    item.serialNumber?.trim() ? `Serial: ${item.serialNumber.trim()}` : '',
    year ? `Bought ${year}` : '',
  ].filter(Boolean);
  return lines.map((line) => `• ${line}`).join('\n');
}

export function plainDescription(item: ListingItem): string {
  const year = boughtYear(item.purchaseDate);
  return [item.name.trim(), item.secondName?.trim(), item.modelNumber.trim() ? `Model ${item.modelNumber.trim()}.` : '', year ? `Bought ${year}.` : '']
    .filter(Boolean)
    .join(' ');
}

export function resolvedTitle(touched: boolean, title: string, suggested: string): string {
  return (touched ? title : suggested).trim();
}
