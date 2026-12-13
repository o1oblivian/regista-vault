import type { SubscriptionTierId } from '@/types/subscription';

import { parseCommercialTrade, type CrewSize } from './businessProfile';

/** Residential is stored as `personal` and Commercial as `business`, the same ids the ledger uses. */
export type OnboardingAccount = 'personal' | 'business';

/**
 * What a profile records about setup, in the words the `profiles` table uses (locally and on Supabase).
 * The app works with older internal ids (`personal`, `business`, `individual`, RESIDENTIAL_SINGLE and so on), so this
 * is the one place the two are translated.
 */
export type ProfileAccountType = 'residential' | 'commercial';
export type ProfileCrewTier = 'solo' | 'crew';
export type ProfilePlanTier = 'residential_solo' | 'residential_duo' | 'commercial_solo' | 'commercial_fleet';

export interface ProfileFields {
  accountType: ProfileAccountType | null;
  /** A trade id such as `electrician`, or the words the owner typed for Other. Commercial accounts only. */
  commercialTrade: string | null;
  crewTier: ProfileCrewTier | null;
  /** The plan chosen during setup, or null when it was skipped. A record of the choice; the store holds the entitlement. */
  planTier: ProfilePlanTier | null;
}

export const EMPTY_PROFILE_FIELDS: ProfileFields = {
  accountType: null,
  commercialTrade: null,
  crewTier: null,
  planTier: null,
};

const PLAN_TIER_BY_ID: Readonly<Record<SubscriptionTierId, ProfilePlanTier>> = {
  RESIDENTIAL_SINGLE: 'residential_solo',
  RESIDENTIAL_DUO: 'residential_duo',
  INDUSTRIAL_SOLO: 'commercial_solo',
  INDUSTRIAL_FLEET: 'commercial_fleet',
};

const PLAN_TIERS: readonly ProfilePlanTier[] = Object.values(PLAN_TIER_BY_ID);

export function planTierForId(tierId: SubscriptionTierId | null | undefined): ProfilePlanTier | null {
  return tierId ? PLAN_TIER_BY_ID[tierId] : null;
}

/**
 * The fields to save when setup finishes. A Residential account never carries a trade or crew, even if one was picked
 * and then changed, so the saved profile always agrees with itself.
 */
export function buildProfileFields(input: {
  account: OnboardingAccount;
  trade: string | null;
  crew: CrewSize | null;
  tierId: SubscriptionTierId | null;
}): ProfileFields {
  const commercial = input.account === 'business';
  return {
    accountType: commercial ? 'commercial' : 'residential',
    commercialTrade: commercial ? parseCommercialTrade(input.trade) : null,
    crewTier: commercial && input.crew ? (input.crew === 'individual' ? 'solo' : 'crew') : null,
    planTier: planTierForId(input.tierId),
  };
}

/** Reads the four columns from a row, dropping anything that is not a known value. */
export function parseProfileFields(row: {
  account_type?: unknown;
  commercial_trade?: unknown;
  crew_tier?: unknown;
  plan_tier?: unknown;
}): ProfileFields {
  const accountType = row.account_type === 'residential' || row.account_type === 'commercial' ? row.account_type : null;
  const crewTier = row.crew_tier === 'solo' || row.crew_tier === 'crew' ? row.crew_tier : null;
  const planTier = PLAN_TIERS.find((tier) => tier === row.plan_tier) ?? null;
  return {
    accountType,
    commercialTrade: parseCommercialTrade(row.commercial_trade),
    crewTier,
    planTier,
  };
}

/** The internal crew size for a saved crew tier. */
export function crewSizeForTier(tier: ProfileCrewTier | null): CrewSize | null {
  return tier === 'solo' ? 'individual' : tier === 'crew' ? 'crew' : null;
}
