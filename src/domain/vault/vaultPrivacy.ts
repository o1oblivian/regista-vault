import type { AssetCategory } from '@/types/asset';

/** Categories that always belong in the Vault, whatever record class the owner chose. */
export const LUXURY_CATEGORIES: readonly AssetCategory[] = ['watches', 'jewellery', 'bags', 'collectibles'];

/** The one rule for what the Vault holds: anything filed as Collectible / Luxury, or in a luxury category. */
export function isVaultItem(item: { recordClass?: string | null; category?: string | null }): boolean {
  return item.recordClass === 'collectible' || LUXURY_CATEGORIES.some((category) => category === item.category);
}

/** The same rule in SQL. `alias` is a fixed table alias, never user input. */
export function vaultItemSql(alias: string): string {
  const categories = LUXURY_CATEGORIES.map((category) => `'${category}'`).join(', ');
  return `(COALESCE(${alias}.filed_as, '') = 'collectible' OR COALESCE(${alias}.category, '') IN (${categories}))`;
}

/**
 * Whether the edit, delete, tax and service controls for an item may appear. A Vault item has them only while it is the
 * one opened from inside the unlocked Luxury Vault. Everything else always has them.
 */
export function canEditItem(item: { id: string; recordClass?: string | null; category?: string | null }, editingId: string | null): boolean {
  return !isVaultItem(item) || item.id === editingId;
}

/** The items a screen may show. While the Vault is locked its items are left out altogether. */
export function visibleItems<T extends { recordClass?: string | null; category?: string | null }>(items: readonly T[], locked: boolean): T[] {
  return locked ? items.filter((item) => !isVaultItem(item)) : [...items];
}

/** The same for documents and services, which carry a mark when their item is in the Vault. */
export function visibleRecords<T extends { isVaultItem?: boolean }>(records: readonly T[], locked: boolean): T[] {
  return locked ? records.filter((record) => !record.isVaultItem) : [...records];
}
