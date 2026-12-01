import type { SQLiteDatabase } from 'expo-sqlite';

import { activateSubscription, deactivateSubscriptions } from '@/db/repositories/subscriptions';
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
      'Policy sub-limit tracker for high-ticket valuables',
      'Tamper-evident insurance claim PDF dossier',
    ],
    callToAction: 'Select Solo Plan',
    isHighlighted: false,
  },
  {
    id: 'RESIDENTIAL_DUO',
    group: 'residential',
    name: 'Residential Duo',
    badge: 'Household // Best Value',
    audience: 'Two linked household devices',
    priceAud: 6.99,
    maxScreens: 2,
    features: [
      '2 linked household devices with shared ledger',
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
    name: 'Industrial Solo',
    badge: 'Sole Contractor & Studio',
    audience: 'Commercial seat, GST split and accountant export',
    priceAud: 9.99,
    maxScreens: 1,
    features: [
      '1 commercial technician seat',
      'Mobile toolroom serial registry & service logs',
      'Australian Sole Trader GST split & accountant export pack',
      'Instant asset write-off & capital depreciation schedule',
    ],
    callToAction: 'Select Industrial Solo',
    isHighlighted: false,
  },
  {
    id: 'INDUSTRIAL_FLEET',
    group: 'industrial',
    name: 'Industrial Fleet',
    badge: 'Crew & Fleet',
    audience: 'Crew devices and fleet asset ledger',
    priceAud: 19.99,
    maxScreens: UNLIMITED_SCREENS,
    features: [
      'Multi-device crew sync & fleet asset ledger',
      'Shared toolroom checkout & asset assignment',
      'Maintenance compliance logbooks & service audit trails',
      'Centralized company tax & equipment records',
    ],
    callToAction: 'Upgrade to Fleet',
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

/** "1 screen", "2 screens", "Unlimited screens" */
export function formatScreens(maxScreens: number): string {
  if (maxScreens === UNLIMITED_SCREENS) return 'Unlimited screens';
  return `${maxScreens} ${maxScreens === 1 ? 'screen' : 'screens'}`;
}

/**
 * Records `tierId` as the active plan, starting today and renewing in a month, and retires any
 * previous plan. This is local entitlement state only: no payment is taken.
 */
export async function subscribeToTier(db: SQLiteDatabase, tierId: SubscriptionTierId): Promise<void> {
  const tier = findTier(tierId);
  const startedAt = todayIso();
  await activateSubscription(db, {
    tierId: tier.id,
    name: tier.name,
    priceAud: tier.priceAud,
    maxScreens: tier.maxScreens,
    startedAt,
    renewsAt: addMonthsIso(startedAt, 1),
  });
}

export async function cancelActivePlan(db: SQLiteDatabase): Promise<void> {
  await deactivateSubscriptions(db);
}
