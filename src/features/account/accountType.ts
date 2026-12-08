import { CATEGORY_SHORT_LABELS, categoriesInDeck, deckOf, type CategoryDeck } from '@/features/assets/categories';
import { RECORD_CLASS_LABELS } from '@/features/records/recordClass';
import { groupOfTier } from '@/services/subscriptionService';
import { RECORD_CLASSES, type AssetCategory, type RecordClass } from '@/types/asset';
import type { SubscriptionTierId } from '@/types/subscription';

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
  business: 'A trade or business, with GST and the accountant pack. Plans: Commercial Solo or Commercial Fleet.',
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
  const rows = categoriesInDeck(deck).map((entry) => ({ value: entry.id, label: CATEGORY_SHORT_LABELS[entry.id] }));
  if (kept !== '' && deckOf(kept) !== deck) rows.unshift({ value: kept, label: CATEGORY_SHORT_LABELS[kept] });
  return rows;
}

/** True when this category may be saved: it is on the ledger, or it is the category the item already had. */
export function categoryAllowed(accountType: AccountType, category: AssetCategory | '', kept: AssetCategory | ''): boolean {
  if (category === '') return false;
  if (kept !== '' && category === kept) return true;
  return deckOf(category) === decksFor(accountType)[0];
}

/**
 * Filing labels. A Commercial plan files into Work. A Residential plan can still flag an item as Work, which is
 * what puts it on the Work tab; GST and the accountant pack stay on the Commercial plan.
 */
export function recordChoices(accountType: AccountType, current: string): { value: '' | RecordClass; label: string }[] {
  const ids: readonly RecordClass[] = accountType === 'business' ? ['work'] : ['personal', 'work', 'school', 'collectible'];
  const options: { value: '' | RecordClass; label: string }[] = [
    { value: '', label: 'Not set' },
    ...ids.map((value) => ({ value, label: RECORD_CLASS_LABELS[value] })),
  ];
  if ((RECORD_CLASSES as readonly string[]).includes(current) && !ids.includes(current as RecordClass)) {
    options.push({ value: current as RecordClass, label: RECORD_CLASS_LABELS[current as RecordClass] });
  }
  return options;
}
