import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback } from 'react';

import { getActiveCurrency } from '@/lib/money';

import { listAssetPhotos } from './repositories/assetPhotos';
import { getAsset, listAssets, listOwnAssets } from './repositories/assets';
import { listBinnedAssets } from './repositories/bin';
import { getCurrency } from './repositories/currency';
import { listBinnedDocuments } from './repositories/documentBin';
import { getDocument, listAssetDocuments, listDocuments } from './repositories/documents';
import { getIssuedDossier } from './repositories/dossiers';
import { getRatesDate } from './repositories/exchangeRates';
import { getMaintenanceItem, listAssetMaintenance, listMaintenance } from './repositories/maintenance';
import {
  getAccessoryAsked,
  getAccessoryNudge,
  getAccountOfferSeen,
  getAssetsView,
  getAutoSync,
  getBusinessTrade,
  getCrewSize,
  getKeptNoteSeen,
  getRemindersEnabled,
  getReviewAsked,
  getValueTourSeen,
  getVaultLockRequired,
  getTaxRateOverrides,
} from './repositories/preferences';
import { getReminderOverrides, getReminderSchedule, getWarrantyReminderLeads } from './repositories/reminderSettings';
import { countStarterItems } from './repositories/starterItems';
import { getLibraryCounts } from './repositories/stats';
import { useLiveQuery } from './useLiveQuery';

/**
 * Screen-facing data hooks. Each one is live: a write anywhere in the app
 * (a new asset, a completed service, a deleted document) refreshes every
 * screen that depends on the affected tables.
 */

/** Every live item, the sample items included: what the home list shows. */
export function useAssets() {
  return useLiveQuery(listAssets, ['assets', 'app_meta']);
}

/** The owner's own items, with no samples. For anything that totals, ranks or reports on what they have. */
export function useOwnAssets() {
  return useLiveQuery(listOwnAssets, ['assets', 'app_meta']);
}

/** The extra photos of one item (its cover is the asset's own photo). */
export function useAssetPhotos(assetId: string) {
  const query = useCallback((db: SQLiteDatabase) => listAssetPhotos(db, assetId), [assetId]);
  return useLiveQuery(query, ['asset_photos']);
}

/** Items in the bin, most recently deleted first. */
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

/** The Assets screen layout. `list` until a saved choice is read. `undefined` while it loads. */
export function useAssetsView() {
  return useLiveQuery(getAssetsView, ['app_meta']);
}

/** Whether background sync is switched on. Defaults to true; `undefined` while it loads. */
export function useAutoSync() {
  return useLiveQuery(getAutoSync, ['app_meta']);
}

/** Whether the owner has already been asked for a store rating. `undefined` while it loads. */
export function useReviewAsked() {
  return useLiveQuery(getReviewAsked, ['app_meta']);
}

/**
 * How many items in the vault use up the free allowance (samples and the Bin left out). `undefined` while it loads.
 * `app_meta` is watched because signing in or out changes which rows the vault shows.
 */
export function useStarterItemCount() {
  return useLiveQuery(countStarterItems, ['assets', 'app_meta']);
}

/** Whether the tour before sign-in has been shown on this phone. `undefined` while it loads. */
export function useValueTourSeen() {
  return useLiveQuery(getValueTourSeen, ['app_meta']);
}

/** Whether the note after the first save has already been shown. `undefined` while it loads. */
export function useKeptNoteSeen() {
  return useLiveQuery(getKeptNoteSeen, ['app_meta']);
}

/** Whether the soft account sheet after a guest's first save has already been shown. `undefined` while it loads. */
export function useAccountOfferSeen() {
  return useLiveQuery(getAccountOfferSeen, ['app_meta']);
}

/** Item ids whose accessory card has already been answered. `undefined` while it loads. */
export function useAccessoryAsked() {
  return useLiveQuery(getAccessoryAsked, ['app_meta']);
}

/** The optional accessory reminder, or null when none is waiting. `undefined` while it loads. */
export function useAccessoryNudge() {
  return useLiveQuery(getAccessoryNudge, ['app_meta']);
}

/** The owner's currency code. undefined while it loads. */
export function useCurrency() {
  return useLiveQuery(getCurrency, ['app_meta']);
}

/** Default tax rates saved in Settings, keyed by currency. */
export function useTaxRateOverrides() {
  return useLiveQuery(getTaxRateOverrides, ['app_meta']);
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

/** The trade and crew size saved with a Commercial plan. Each is null until they answer. */
export function useBusinessProfile() {
  const trade = useLiveQuery(getBusinessTrade, ['app_meta']);
  const crew = useLiveQuery(getCrewSize, ['app_meta']);
  return { trade: trade.data ?? null, crew: crew.data ?? null };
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
