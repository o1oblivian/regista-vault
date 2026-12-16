import { RECORD_CLASSES, type AssetCategory, type RecordClass } from '@/types/asset';
import type { SubscriptionTierId } from '@/types/subscription';

import { CATEGORY_SHORT_LABELS, categoriesInDeck, compareCategoryLabels, deckOf, type CategoryDeck } from '../assets/categories';
import { RECORD_CLASS_LABELS } from '../records/recordClass';
import { groupOfTier } from '../subscription/tiers';

/** What the owner uses Regista for. The plan decides it. A stored "both" does not open the other list. */
export const ACCOUNT_TYPES = ['personal', 'business', 'dual'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const DEFAULT_ACCOUNT_TYPE: AccountType = 'personal';

/** The names people see. They match the plans: a Residential plan or a Commercial plan. */
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  personal: 'Residential',
  business: 'Commercial',
  dual: 'Both',
};

export const ACCOUNT_TYPE_DESCRIPTIONS: Record<AccountType, string> = {
  personal: 'Your home and household gear. Plans: Residential Solo or Residential Duo.',
  business: 'A trade or business, with business categories and every item filed as Work. Plans: Commercial Solo or Commercial Fleet.',
  dual: 'A saved Both stays on the household list. Business categories need a Commercial plan.',
};

/** A stored value as an account type, or the default when it is missing or unknown. */
export function parseAccountType(value: unknown): AccountType {
  return ACCOUNT_TYPES.find((type) => type === value) ?? DEFAULT_ACCOUNT_TYPE;
}

/**
 * The ledger a plan is allowed to file into. No plan, and every Residential plan, is the household list.
 * Only a Commercial plan (stored as the industrial group) opens the business list. A saved account type cannot.
 */
export function ledgerForTier(tierId: SubscriptionTierId | null | undefined): AccountType {
  if (!tierId) return 'personal';
  return groupOfTier(tierId) === 'industrial' ? 'business' : 'personal';
}

/** The category deck this ledger can file new items into. One deck, never both. */
export function decksFor(accountType: AccountType): readonly CategoryDeck[] {
  return accountType === 'business' ? ['business'] : ['personal'];
}

/**
 * Categories offered when filing. The other deck is absent. An item already filed there keeps its own
 * category so editing does not wipe it, and nothing else from that deck is offered.
 */
export function categoryChoices(
  accountType: AccountType,
  kept: AssetCategory | ''
): { value: AssetCategory; label: string }[] {
  const deck = decksFor(accountType)[0];
  const rows = categoriesInDeck(deck)
    .map((entry) => ({ value: entry.id, label: CATEGORY_SHORT_LABELS[entry.id] }))
    .sort((a, b) => compareCategoryLabels(a.label, b.label));
  if (kept !== '' && deckOf(kept) !== deck) rows.unshift({ value: kept, label: CATEGORY_SHORT_LABELS[kept] });
  return rows;
}

/**
 * The category list for this item. A Commercial plan always uses the trade list. Filing an item as Work does too,
 * so a tool is not stuck in the household list just because the plan started as Residential.
 */
export function filingLedger(accountType: AccountType, recordClass: string): AccountType {
  return accountType === 'business' || recordClass === 'work' ? 'business' : accountType;
}

/**
 * Household and commercial lists use different ids for the same name (cars and vehicles, garden and grounds,
 * safety and security). Changing the filing follows that name, so the grid does not show it twice.
 */
export function categoryForFiling(category: AssetCategory | '', filing: AccountType): AssetCategory | '' {
  if (category === '') return '';
  const deck = decksFor(filing)[0];
  if (deckOf(category) === deck) return category;
  const twin = (
    {
      cars: 'vehicles',
      vehicles: 'cars',
      garden: 'grounds',
      grounds: 'garden',
      safety: 'security',
      security: 'safety',
    } as const
  )[category as 'cars' | 'vehicles' | 'garden' | 'grounds' | 'safety' | 'security'];
  if (twin && deckOf(twin) === deck && CATEGORY_SHORT_LABELS[twin] === CATEGORY_SHORT_LABELS[category]) return twin;
  return category;
}

/**
 * True when this category may be saved for this filing. The plan's own list is always allowed, and so is the list
 * for how the item is filed. Work filing may use a trade category on a Residential plan. The category it already
 * had is kept either way.
 */
export function categoryAllowedForFiling(
  accountType: AccountType,
  recordClass: string,
  category: AssetCategory | '',
  kept: AssetCategory | ''
): boolean {
  if (categoryAllowed(accountType, category, kept)) return true;
  return categoryAllowed(filingLedger(accountType, recordClass), category, kept);
}

/** True when this category may be saved: it is on the ledger, or it is the category the item already had. */
export function categoryAllowed(accountType: AccountType, category: AssetCategory | '', kept: AssetCategory | ''): boolean {
  if (category === '') return false;
  if (kept !== '' && category === kept) return true;
  return deckOf(category) === decksFor(accountType)[0];
}

/**
 * Filing labels. Every record is filed under one of them, so there is no "Not set" choice. A Commercial plan
 * leads with Work, and Personal, School and Collectible stay available. A Residential plan can still flag an
 * item as Work, which is what puts it on the Work tab.
 */
export function recordChoices(accountType: AccountType, current: string): { value: RecordClass; label: string }[] {
  const ids: readonly RecordClass[] =
    accountType === 'business' ? ['work', 'personal', 'school', 'collectible'] : ['personal', 'work', 'school', 'collectible'];
  const options = ids.map((value) => ({ value, label: RECORD_CLASS_LABELS[value] }));
  if ((RECORD_CLASSES as readonly string[]).includes(current) && !ids.includes(current as RecordClass)) {
    options.push({ value: current as RecordClass, label: RECORD_CLASS_LABELS[current as RecordClass] });
  }
  return options;
}
