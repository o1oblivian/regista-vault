import type { SQLiteDatabase } from 'expo-sqlite';

import { assetVisible } from '@/db/accountScope';
import { rowToAsset } from '@/db/mappers';
import { dbAll } from '@/db/query';
import type { AssetRow } from '@/db/rows';
import { isSampleId } from '@/domain/assets/sampleItems';
import type { Asset } from '@/types/asset';

import { pairKey, planAlerts, type RecallAlert } from './recallAlerts';
import type { FetchLike, GlobalFeedSource } from './recallFeeds';
import { isStale, loadDismissed, loadNotified, loadSavedRecalls, markNotified, MONITOR_MS, refreshRecalls } from './recallStore';
import { matchRecalls } from './recalls';

/**
 * The current account's live items, read here with the same filter as the Assets screen. It stays out of the assets
 * repository so a background wake-up does not load photo and file storage it never uses.
 */
async function listOwnedAssets(db: SQLiteDatabase): Promise<Asset[]> {
  const rows = await dbAll<AssetRow>(db, `SELECT * FROM assets WHERE deleted_at IS NULL AND ${assetVisible()}`);
  // Sample items are not the owner's goods, so they are never checked against recall notices.
  return rows.map(rowToAsset).filter((asset) => !isSampleId(asset.id));
}

export interface MonitorOptions {
  /** ISO day, used to bound the direct feeds' date range. */
  today: string;
  now: number;
  /** Sends the system notifications. Resolves true when they were delivered. */
  notify: (alerts: RecallAlert[]) => Promise<boolean>;
  globalFeed?: GlobalFeedSource;
  fetchImpl?: FetchLike;
  /** A saved list younger than this is matched without a request. Defaults to `MONITOR_MS`. */
  maxAgeMs?: number;
}

export interface MonitorResult {
  /** The public lists were fetched and saved on this run. */
  fetched: boolean;
  /** Every current match for the owner's items, dismissed pairs excluded. */
  matches: number;
  /** Notifications handed to `notify` on this run. */
  alerted: number;
}

/**
 * One recall check, the same whether the app was just opened or the system woke it in the background:
 * refresh the public list when it is old, match it against the items on this device, and announce each
 * item and notice pair once. Item data never leaves the phone; only the public list is downloaded.
 *
 * A pair is recorded as announced only after its notification was delivered, so a denied permission or a
 * failed delivery is retried on the next run instead of being lost.
 */
export async function runRecallMonitor(db: SQLiteDatabase, options: MonitorOptions): Promise<MonitorResult> {
  let saved = await loadSavedRecalls(db);
  let fetched = false;
  if (isStale(saved, options.now, options.maxAgeMs ?? MONITOR_MS)) {
    const outcome = await refreshRecalls(db, options.today, options.now, options.fetchImpl, options.globalFeed);
    saved = outcome.saved;
    fetched = outcome.kind === 'updated';
  }

  const [assets, dismissed, notified] = await Promise.all([listOwnedAssets(db), loadDismissed(db), loadNotified(db)]);
  const matches = matchRecalls(assets, saved.recalls, dismissed);
  const fresh = matches.filter((match) => !notified.has(pairKey(match)));
  if (fresh.length === 0) return { fetched, matches: matches.length, alerted: 0 };

  const alerts = planAlerts(fresh);
  const delivered = await options.notify(alerts);
  if (!delivered) return { fetched, matches: matches.length, alerted: 0 };

  await markNotified(db, fresh.map(pairKey));
  return { fetched, matches: matches.length, alerted: alerts.length };
}
