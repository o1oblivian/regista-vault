import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from '@/lib/ids';
import { SUBSCRIPTION_TIER_IDS, type Subscription, type SubscriptionTierId } from '@/types/subscription';

import { dbFirst, dbRun, dbTransaction } from '../query';

interface SubscriptionRow {
  id: string;
  tier_id: string;
  name: string;
  price_aud: number;
  billing_interval: string;
  max_screens: number;
  is_active: number;
  started_at: string;
  renews_at: string;
}

function isTierId(value: string): value is SubscriptionTierId {
  return (SUBSCRIPTION_TIER_IDS as readonly string[]).includes(value);
}

function rowToSubscription(row: SubscriptionRow): Subscription | null {
  // A tier this build does not know (for example from a newer app version) is ignored, not guessed at.
  if (!isTierId(row.tier_id)) return null;
  return {
    id: row.id,
    tierId: row.tier_id,
    name: row.name,
    priceAud: row.price_aud,
    billingInterval: row.billing_interval,
    maxScreens: row.max_screens,
    isActive: row.is_active === 1,
    startedAt: row.started_at,
    renewsAt: row.renews_at,
  };
}

/** The plan currently in force, or null when the user has not chosen one. */
export async function getActiveSubscription(db: SQLiteDatabase): Promise<Subscription | null> {
  const row = await dbFirst<SubscriptionRow>(
    db,
    'SELECT * FROM subscriptions WHERE is_active = 1 ORDER BY started_at DESC, rowid DESC LIMIT 1'
  );
  return row ? rowToSubscription(row) : null;
}

export interface NewSubscriptionInput {
  tierId: SubscriptionTierId;
  name: string;
  priceAud: number;
  maxScreens: number;
  startedAt: string;
  renewsAt: string;
}

/** Makes `input` the one active plan, retiring any previous one in the same transaction. */
export async function activateSubscription(db: SQLiteDatabase, input: NewSubscriptionInput): Promise<string> {
  const id = createId('sub');
  await dbTransaction(db, async () => {
    await dbRun(db, 'UPDATE subscriptions SET is_active = 0 WHERE is_active = 1');
    await dbRun(
      db,
      `INSERT INTO subscriptions (
         id, tier_id, name, price_aud, billing_interval, max_screens, is_active, started_at, renews_at
       ) VALUES (?, ?, ?, ?, 'monthly', ?, 1, ?, ?)`,
      [id, input.tierId, input.name, input.priceAud, input.maxScreens, input.startedAt, input.renewsAt]
    );
  });
  return id;
}

export async function deactivateSubscriptions(db: SQLiteDatabase): Promise<void> {
  await dbRun(db, 'UPDATE subscriptions SET is_active = 0 WHERE is_active = 1');
}
