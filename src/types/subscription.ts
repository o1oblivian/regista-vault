export const SUBSCRIPTION_TIER_IDS = [
  'RESIDENTIAL_SINGLE',
  'RESIDENTIAL_DUO',
  'INDUSTRIAL_SOLO',
  'INDUSTRIAL_FLEET',
] as const;
export type SubscriptionTierId = (typeof SUBSCRIPTION_TIER_IDS)[number];

export type PlanGroup = 'residential' | 'industrial';

export type PlanAction = 'invite-partner' | 'add-technician';

/** `max_screens` value meaning "no limit". SQLite stores it as an ordinary integer. */
export const UNLIMITED_SCREENS = -1;

/** A plan that can be chosen. Prices are monthly, in US dollars. */
export interface SubscriptionTier {
  id: SubscriptionTierId;
  group: PlanGroup;
  name: string;
  /** Who the plan is for, shown as the micro-badge above the name. */
  badge: string;
  /** One line of what the plan is, used for accessibility and the Settings summary. */
  audience: string;
  priceAud: number;
  maxScreens: number;
  /** Bullet list shown on the plan card. */
  features: readonly string[];
  /** Label of the card's button when it is not the current plan. */
  callToAction: string;
  /** Draws the card with an accent border; used for the best-value plan. */
  isHighlighted: boolean;
  /** An extra button on the card: invite a household partner or add a crew technician. */
  action?: PlanAction;
}

/** A plan the user has chosen, as recorded in the `subscriptions` table. */
export interface Subscription {
  id: string;
  tierId: SubscriptionTierId;
  name: string;
  priceAud: number;
  billingInterval: string;
  maxScreens: number;
  isActive: boolean;
  /** ISO `YYYY-MM-DD`. */
  startedAt: string;
  /** ISO `YYYY-MM-DD`. */
  renewsAt: string;
}
