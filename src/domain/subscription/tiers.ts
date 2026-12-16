import { formatUsd } from '@/lib/money';
import {
  UNLIMITED_SCREENS,
  type PlanGroup,
  type SubscriptionTier,
  type SubscriptionTierId,
} from '@/types/subscription';

/**
 * Items that can be saved with no plan. One number, so the limit, the plan cards and every line that mentions it
 * agree. The rule that applies it is `planGate` in `features/subscription`.
 */
export const STARTER_ITEM_LIMIT = 15;

// What a plan adds is only what the app actually holds back without one: the item limit, the Commercial categories,
// and the extra linked accounts. Warranty alerts, proof, exports and the dossier are free, so no card claims them.
const UNLIMITED_ITEMS = `Unlimited items, instead of the ${STARTER_ITEM_LIMIT} free`;
const COMMERCIAL_CATEGORIES = 'Commercial categories, kept apart from the household list';
const CANCEL_ANY_TIME = 'Cancel any time: everything you saved stays yours';

/**
 * The four plans. Prices are monthly, in US dollars. (The field is still called `priceAud`, and the database
 * column `price_aud`, from before the change; the values are USD.)
 */
export const SUBSCRIPTION_TIERS: readonly SubscriptionTier[] = [
  {
    id: 'RESIDENTIAL_SINGLE',
    group: 'residential',
    name: 'Residential Solo',
    badge: 'Personal Vault',
    audience: 'Single user',
    priceAud: 4.99,
    maxScreens: 1,
    features: [UNLIMITED_ITEMS, CANCEL_ANY_TIME],
    callToAction: 'Select Solo Plan',
    isHighlighted: false,
  },
  {
    id: 'RESIDENTIAL_DUO',
    group: 'residential',
    name: 'Residential Duo',
    badge: 'Household // Best Value',
    audience: 'Two linked accounts',
    priceAud: 6.99,
    maxScreens: 2,
    features: [
      UNLIMITED_ITEMS,
      '2 linked accounts sharing one collection',
      'Invite your partner from Settings',
      CANCEL_ANY_TIME,
    ],
    callToAction: 'Start Duo Plan',
    isHighlighted: true,
    action: 'invite-partner',
  },
  {
    id: 'INDUSTRIAL_SOLO',
    group: 'industrial',
    name: 'Commercial Solo',
    badge: 'Sole trader & studio',
    audience: 'Sole trader or studio',
    priceAud: 9.99,
    maxScreens: 1,
    features: [UNLIMITED_ITEMS, COMMERCIAL_CATEGORIES, 'Every item filed as Work', CANCEL_ANY_TIME],
    callToAction: 'Select Commercial Solo',
    isHighlighted: false,
  },
  {
    id: 'INDUSTRIAL_FLEET',
    group: 'industrial',
    name: 'Commercial Fleet',
    badge: 'Crew & fleet',
    audience: 'Crew accounts on one ledger',
    priceAud: 19.99,
    maxScreens: UNLIMITED_SCREENS,
    features: [
      UNLIMITED_ITEMS,
      COMMERCIAL_CATEGORIES,
      'Unlimited crew accounts sharing one collection',
      'Every item filed as Work',
      CANCEL_ANY_TIME,
    ],
    callToAction: 'Select Commercial Fleet',
    isHighlighted: false,
    action: 'add-technician',
  },
];

export function tiersForGroup(group: PlanGroup): SubscriptionTier[] {
  return SUBSCRIPTION_TIERS.filter((tier) => tier.group === group);
}

export function findTier(id: SubscriptionTierId): SubscriptionTier {
  const tier = SUBSCRIPTION_TIERS.find((candidate) => candidate.id === id);
  if (!tier) throw new Error(`Unknown subscription tier: ${id}`);
  return tier;
}

export function groupOfTier(id: SubscriptionTierId): PlanGroup {
  return findTier(id).group;
}

/** "$4.99": the amount alone, for the large figure on a plan card. */
export function formatTierAmount(priceAud: number): string {
  return formatUsd(priceAud);
}

/** "$4.99 USD / mo" */
export function formatTierPrice(priceAud: number): string {
  return `${formatUsd(priceAud)} USD / mo`;
}

/** "1 account", "2 accounts", "Unlimited accounts". */
export function formatAccounts(maxScreens: number): string {
  if (maxScreens === UNLIMITED_SCREENS) return 'Unlimited accounts';
  const count = Math.max(0, maxScreens);
  return `${count} ${count === 1 ? 'account' : 'accounts'}`;
}
