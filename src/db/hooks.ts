import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useSyncExternalStore } from 'react';

import { useAuth } from '@/features/auth/AuthContext';

import { getAsset, listAssets } from './repositories/assets';
import { listAssetPhotos } from './repositories/assetPhotos';
import { listBinnedAssets } from './repositories/bin';
import { getIssuedDossier } from './repositories/dossiers';
import { listBinnedDocuments } from './repositories/documentBin';
import { getDocument, listAssetDocuments, listDocuments } from './repositories/documents';
import { getMaintenanceItem, listAssetMaintenance, listMaintenance } from './repositories/maintenance';
import { getActiveCurrency } from '@/lib/money';

import { getCurrency } from './repositories/currency';
import { getRatesDate } from './repositories/exchangeRates';
import { getReminderOverrides, getReminderSchedule, getWarrantyReminderLeads } from './repositories/reminderSettings';
import {
  getAccountType,
  getAutoSync,
  getBusinessTrade,
  getCrewSize,
  getRemindersEnabled,
  getVaultLockRequired,
  getWelcomeSeen,
} from './repositories/preferences';
import { getLibraryCounts } from './repositories/stats';
import { getActiveSubscription } from './repositories/subscriptions';
import { ledgerForTier, type AccountType } from '@/features/account/accountType';
import { entitlementForAccount } from '@/features/subscription/householdEntitlement';
import { useHouseholdTier } from '@/features/subscription/householdEntitlementStore';
import { getPublishedPlan, subscribePublishedPlan } from '@/features/subscription/planRefresh';
import { useLiveQuery } from './useLiveQuery';

/**
 * Screen-facing data hooks. Each one is live: a write anywhere in the app
 * (a new asset, a completed service, a deleted document) refreshes every
 * screen that depends on the affected tables.
 */

export function useAssets() {
  return useLiveQuery(listAssets, ['assets', 'app_meta']);
}

/** Items in the bin, most recently deleted first. */
/** The extra photos of one item (its cover is the asset's own photo). */
export function useAssetPhotos(assetId: string) {
  const query = useCallback((db: SQLiteDatabase) => listAssetPhotos(db, assetId), [assetId]);
  return useLiveQuery(query, ['asset_photos']);
}

export function useBinnedAssets() {
  return useLiveQuery(listBinnedAssets, ['assets', 'app_meta']);
}

/** Documents in the bin, most recently deleted first. */
export function useBinnedDocuments() {
  return useLiveQuery(listBinnedDocuments, ['documents', 'assets', 'app_meta']);
}

export function useAsset(id: string) {
  const query = useCallback((db: SQLiteDatabase) => getAsset(db, id), [id]);
  return useLiveQuery(query, ['assets', 'app_meta']);
}

export function useMaintenanceItems() {
  return useLiveQuery(listMaintenance, ['maintenance_records', 'assets', 'app_meta']);
}

export function useMaintenanceItem(id: string) {
  const query = useCallback((db: SQLiteDatabase) => getMaintenanceItem(db, id), [id]);
  return useLiveQuery(query, ['maintenance_records', 'assets']);
}

export function useAssetMaintenance(assetId: string) {
  const query = useCallback((db: SQLiteDatabase) => listAssetMaintenance(db, assetId), [assetId]);
  return useLiveQuery(query, ['maintenance_records']);
}

export function useDocuments() {
  return useLiveQuery(listDocuments, ['documents', 'assets', 'app_meta']);
}

export function useDocument(id: string) {
  const query = useCallback((db: SQLiteDatabase) => getDocument(db, id), [id]);
  return useLiveQuery(query, ['documents', 'assets']);
}

export function useLibraryCounts() {
  return useLiveQuery(getLibraryCounts, ['assets', 'documents', 'maintenance_records', 'app_meta']);
}

/** Whether the Vault requires biometrics. Defaults to true until the user turns it off. */
export function useVaultLockRequired() {
  return useLiveQuery(getVaultLockRequired, ['app_meta']);
}

/** Whether reminders are switched on. Defaults to false until the owner opts in. */
export function useRemindersEnabled() {
  return useLiveQuery(getRemindersEnabled, ['app_meta']);
}

/** The global reminder cadence and times. `undefined` while it loads. */
export function useReminderSchedule() {
  return useLiveQuery(getReminderSchedule, ['app_meta']);
}

/** Per-service reminder changes, keyed by maintenance record id. `undefined` while they load. */
export function useReminderOverrides() {
  return useLiveQuery(getReminderOverrides, ['app_meta']);
}

/** Warranty days an item has chosen, when they are not 14 and 3. `undefined` while they load. */
export function useWarrantyReminderLeads() {
  return useLiveQuery(getWarrantyReminderLeads, ['app_meta']);
}

/** Whether background sync is switched on. Defaults to true; `undefined` while it loads. */
export function useAutoSync() {
  return useLiveQuery(getAutoSync, ['app_meta']);
}

/** Whether the first-run welcome has been dealt with. `undefined` while it loads. */
export function useWelcomeSeen() {
  return useLiveQuery(getWelcomeSeen, ['app_meta']);
}

/** The owner's currency code. undefined while it loads. */
export function useCurrency() {
  return useLiveQuery(getCurrency, ['app_meta']);
}

/**
 * The owner's currency code, always a string. Components must use this (not getActiveCurrency()) when they print
 * money: the React Compiler caches a call with no arguments, so a screen would keep the old currency after a change.
 */
export function useActiveCurrency(): string {
  const { data } = useCurrency();
  return data ?? getActiveCurrency();
}

/** When the exchange rates in use were published; null while only the built-in estimates exist. */
export function useRatesDate() {
  return useLiveQuery(getRatesDate, ['app_meta']);
}

/** The owner's account type. undefined while it loads, so callers can fall back to personal. */
export function useAccountType() {
  return useLiveQuery(getAccountType, ['app_meta']);
}

/** The trade and crew size saved with a Commercial plan. Each is null until they answer. */
export function useBusinessProfile() {
  const trade = useLiveQuery(getBusinessTrade, ['app_meta']);
  const crew = useLiveQuery(getCrewSize, ['app_meta']);
  return { trade: trade.data ?? null, crew: crew.data ?? null };
}

/**
 * The plan the signed-in account chose. Another account's plan, and a signed-out phone, return nothing.
 * A purchase publishes the new plan in the same turn it is saved, so this updates without waiting for the
 * database listener or an app restart. The listener still refreshes a plan that changes in the background.
 */
export function useActiveSubscription() {
  const { status, user } = useAuth();
  const ownerId = status === 'signedIn' && user ? user.id : '';
  const published = useSyncExternalStore(subscribePublishedPlan, getPublishedPlan, getPublishedPlan);
  const query = useCallback((db: SQLiteDatabase) => getActiveSubscription(db, ownerId), [ownerId]);
  const live = useLiveQuery(query, ['subscriptions']);
  if (ownerId !== '' && published?.ownerId === ownerId) {
    return { data: published.plan, error: live.error, isLoading: false };
  }
  return live;
}

/**
 * The tier that unlocks the ledger and removes the free-item limit. A partner or technician inherits the
 * owner's paid household plan. Undefined while that lookup is still in flight.
 */
export function useEffectiveTierId() {
  const { data, isLoading } = useActiveSubscription();
  const householdTierId = useHouseholdTier();
  return entitlementForAccount({
    localTierId: isLoading ? undefined : (data?.tierId ?? null),
    householdTierId,
  });
}

/** The ledger the active plan allows. No plan, and every Residential plan, is the household list. */
export function useLedger(): AccountType {
  return ledgerForTier(useEffectiveTierId() ?? undefined);
}

/** The dossier this device issued under `id`, or null when there is none. */
export function useIssuedDossier(id: string) {
  const query = useCallback((db: SQLiteDatabase) => getIssuedDossier(db, id), [id]);
  return useLiveQuery(query, ['dossiers']);
}

export function useAssetDocuments(assetId: string) {
  const query = useCallback((db: SQLiteDatabase) => listAssetDocuments(db, assetId), [assetId]);
  return useLiveQuery(query, ['documents']);
}
