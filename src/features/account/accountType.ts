import type { CategoryDeck } from '@/features/assets/categories';

/** What the owner uses Regista for. It decides which category deck the Assets menu offers. */
export const ACCOUNT_TYPES = ['personal', 'business', 'dual'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const DEFAULT_ACCOUNT_TYPE: AccountType = 'personal';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  personal: 'Personal',
  business: 'Business',
  dual: 'Both',
};

export const ACCOUNT_TYPE_DESCRIPTIONS: Record<AccountType, string> = {
  personal: 'Luxury, lifestyle and household warranties.',
  business: 'Equipment, tax record-keeping and operational gear.',
  dual: 'Full access to both asset ecosystems.',
};

/** A stored value as an account type, or the default when it is missing or unknown. */
export function parseAccountType(value: unknown): AccountType {
  return ACCOUNT_TYPES.find((type) => type === value) ?? DEFAULT_ACCOUNT_TYPE;
}

/** The category decks an account can browse. A dual account gets both, with a switch between them. */
export function decksFor(accountType: AccountType): readonly CategoryDeck[] {
  if (accountType === 'business') return ['business'];
  if (accountType === 'dual') return ['personal', 'business'];
  return ['personal'];
}
