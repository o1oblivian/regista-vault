import type { SubscriptionTierId } from '@/types/subscription';

/**
 * Live sync is for a household or a crew sharing one collection. A free account, Residential Solo and
 * Commercial Solo each have a single seat, so they keep a backup without a live feed between devices.
 */
export function planHasLiveSync(tierId: SubscriptionTierId | null | undefined): boolean {
  return tierId === 'RESIDENTIAL_DUO' || tierId === 'INDUSTRIAL_FLEET';
}

export const LIVE_SYNC_PLAN_LINE = 'Available on Residential Duo & Commercial multi-seat plans';
