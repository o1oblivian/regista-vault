import type { SQLiteDatabase } from 'expo-sqlite';

import { activateSubscription, deactivateSubscriptions, getActiveSubscription } from '@/db/repositories/subscriptions';
import { publishPlan } from '@/features/subscription/planRefresh';
import { addMonthsIso, todayIso } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import {
  UNLIMITED_SCREENS,
  type PlanGroup,
  type SubscriptionTier,
  type SubscriptionTierId,
} from '@/types/subscription';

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
    features: [
      'Single-device offline biometric vault',
      'Warranty countdown alerts & purchase proof',
      'Coverage status and product recall watch',
      'Tamper-evident claim PDF dossier with replacement values',
    ],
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
      '2 linked accounts on one ledger',
      'Unified household appliance, luxury & electronics vault',
      'Shared warranty expiration & service alerts',
      'Joint proof-of-purchase & insurance claim filing',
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
    audience: 'Commercial categories and accountant export',
    priceAud: 9.99,
    maxScreens: 1,
    features: [
      'Commercial categories, separate from the household list',
      '1 commercial account',
      'Service logs and the accountant export pack',
      'Accountant schedule with GST and business-use columns',
    ],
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
      'Commercial categories, separate from the household list',
      'Crew accounts on one commercial ledger',
      'Shared service logs and the accountant export pack',
      'Company equipment records in one place',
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

/**
 * Records `tierId` as the active plan, starting today and renewing in a month, and retires any
 * previous plan. This is local entitlement state only: no payment is taken.
 */
export async function subscribeToTier(db: SQLiteDatabase, tierId: SubscriptionTierId, ownerId: string): Promise<void> {
  const tier = findTier(tierId);
  const startedAt = todayIso();
  await activateSubscription(db, {
    ownerId,
    tierId: tier.id,
    name: tier.name,
    priceAud: tier.priceAud,
    maxScreens: tier.maxScreens,
    startedAt,
    renewsAt: addMonthsIso(startedAt, 1),
  });
  publishPlan(ownerId, await getActiveSubscription(db, ownerId));
}

export async function cancelActivePlan(db: SQLiteDatabase, ownerId: string): Promise<void> {
  await deactivateSubscriptions(db, ownerId);
  publishPlan(ownerId, null);
}
