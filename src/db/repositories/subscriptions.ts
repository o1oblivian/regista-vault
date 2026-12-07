import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from '@/lib/ids';
import { SUBSCRIPTION_TIER_IDS, type Subscription, type SubscriptionTierId } from '@/types/subscription';

import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';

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
  owner_id: string | null;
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

/**
 * The plan this account chose, or null. A plan with no owner, or another account's plan, is not returned.
 * Signed out (`ownerId` empty) has no plan.
 */
export async function getActiveSubscription(db: SQLiteDatabase, ownerId: string): Promise<Subscription | null> {
  if (ownerId === '') return null;
  const row = await dbFirst<SubscriptionRow>(
    db,
    'SELECT * FROM subscriptions WHERE is_active = 1 AND owner_id = ? ORDER BY started_at DESC, rowid DESC LIMIT 1',
    [ownerId]
  );
  return row ? rowToSubscription(row) : null;
}

export interface NewSubscriptionInput {
  /** The account this plan belongs to. Another account on the same phone does not see it. */
  ownerId: string;
  tierId: SubscriptionTierId;
  name: string;
  priceAud: number;
  maxScreens: number;
  startedAt: string;
  renewsAt: string;
}

/** Makes `input` this account's active plan. Other accounts' plans on this phone are left as they are. */
export async function activateSubscription(db: SQLiteDatabase, input: NewSubscriptionInput): Promise<string> {
  const id = createId('sub');
  await dbTransaction(db, async () => {
    await dbRun(db, 'UPDATE subscriptions SET is_active = 0 WHERE is_active = 1 AND owner_id = ?', [input.ownerId]);
    await dbRun(
      db,
      `INSERT INTO subscriptions (
         id, tier_id, name, price_aud, billing_interval, max_screens, is_active, started_at, renews_at, owner_id
       ) VALUES (?, ?, ?, ?, 'monthly', ?, 1, ?, ?, ?)`,
      [id, input.tierId, input.name, input.priceAud, input.maxScreens, input.startedAt, input.renewsAt, input.ownerId]
    );
  });
  return id;
}

/**
 * A plan saved before accounts were recorded has no owner. Give it to the first account that
 * already had a workspace on this phone, which is the account that was here before a later sign-up.
 * An account with no workspace yet does not receive it.
 */
export async function claimUnownedPlan(db: SQLiteDatabase): Promise<void> {
  const keys = await dbAll<{ key: string }>(
    db,
    `SELECT key FROM app_meta WHERE key LIKE 'sync.workspace.%' ORDER BY rowid ASC`
  );
  // One key can be the account that just signed up. Only an earlier account, with someone after them, keeps the plan.
  if (keys.length < 2) return;
  const ownerId = keys[0]?.key.slice('sync.workspace.'.length) ?? '';
  if (ownerId === '') return;
  await dbRun(db, 'UPDATE subscriptions SET owner_id = ? WHERE is_active = 1 AND owner_id IS NULL', [ownerId]);
}

/** Retires the active plan for this account only. */
export async function deactivateSubscriptions(db: SQLiteDatabase, ownerId: string): Promise<void> {
  if (ownerId === '') return;
  await dbRun(db, 'UPDATE subscriptions SET is_active = 0 WHERE is_active = 1 AND owner_id = ?', [ownerId]);
}
