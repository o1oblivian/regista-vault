import type { SQLiteDatabase } from 'expo-sqlite';

import { DEFAULT_ACCOUNT_TYPE, parseAccountType, type AccountType } from '@/domain/account/accountType';
import { parseTaxRate, type TaxRateOverrides } from '@/domain/tax/taxPresets';
import {
  parseBusinessTrade,
  parseCrewSize,
  type BusinessTrade,
  type CrewSize,
} from '@/domain/account/businessProfile';

import { parseLanguagePreference, type LanguagePreference } from '@/lib/i18n/languages';

import { ACTIVE_USER_KEY, NULL_OWNER_KEY } from '../accountScope';
import { dbFirst, dbRun } from '../query';

/** User preferences live in the `app_meta` key/value table, under a `pref.` prefix. */
const PREFIX = 'pref.';

export const PREFERENCE_KEYS = {
  vaultBiometricLock: 'vault_biometric_lock',
  remindersEnabled: 'reminders_enabled',
  accountType: 'account_type',
  businessTrade: 'business_trade',
  crewSize: 'crew_size',
  autoSync: 'auto_sync',
  language: 'language',
  reminderSchedule: 'reminder_schedule',
  reminderOverrides: 'reminder_overrides',
  warrantyReminderLeads: 'warranty_reminder_leads',
  valueTourSeen: 'value_tour_seen',
  keptNoteSeen: 'kept_note_seen',
  accountOfferSeen: 'account_offer_seen',
  installId: 'install_id',
  appOpenDay: 'app_open_day',
  appFirstOpenAt: 'app_first_open_at',
  appOpenPingAt: 'app_open_ping_at',
  appOpenPingStatus: 'app_open_ping_status',
  accessoryAsked: 'accessory_asked',
  accessoryNudge: 'accessory_nudge',
  reviewAsked: 'review_asked',
  samplesDismissed: 'samples_dismissed',
  assetsView: 'assets_view',
  businessName: 'business_name',
  taxRateOverrides: 'tax_rate_overrides',
} as const;

export type PreferenceKey = (typeof PREFERENCE_KEYS)[keyof typeof PREFERENCE_KEYS];

export async function getBooleanPreference(
  db: SQLiteDatabase,
  key: PreferenceKey,
  fallback: boolean
): Promise<boolean> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [PREFIX + key]);
  return row ? row.value === '1' : fallback;
}

export async function setBooleanPreference(db: SQLiteDatabase, key: PreferenceKey, value: boolean): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [PREFIX + key, value ? '1' : '0']);
}

/** A preference stored as text, such as JSON. `null` when it has never been saved. */
export async function getTextPreference(db: SQLiteDatabase, key: PreferenceKey): Promise<string | null> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [PREFIX + key]);
  return row?.value ?? null;
}

export async function setTextPreference(db: SQLiteDatabase, key: PreferenceKey, value: string): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [PREFIX + key, value]);
}

/** The Assets screen layout. `tiles` is the grid. Anything else, including a missing value, is the list. */
export type AssetsView = 'list' | 'tiles';

export function parseAssetsView(value: string | null): AssetsView {
  return value === 'tiles' ? 'tiles' : 'list';
}

export async function getAssetsView(db: SQLiteDatabase): Promise<AssetsView> {
  return parseAssetsView(await getTextPreference(db, PREFERENCE_KEYS.assetsView));
}

export function setAssetsView(db: SQLiteDatabase, mode: AssetsView): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.assetsView, mode);
}

/** Whether the Vault asks for Face ID or a fingerprint. On unless the user turned it off. */
export function getVaultLockRequired(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.vaultBiometricLock, true);
}

/** Whether warranty and service reminders are scheduled. Off until the owner opts in and grants permission. */
export function getRemindersEnabled(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.remindersEnabled, false);
}

export function setRemindersEnabled(db: SQLiteDatabase, enabled: boolean): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.remindersEnabled, enabled);
}

/** Whether the app syncs in the background while signed in. On unless the owner turned it off. */
export function getAutoSync(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.autoSync, true);
}

export function setAutoSync(db: SQLiteDatabase, enabled: boolean): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.autoSync, enabled);
}

/** The app language choice. Auto until the owner picks one; kept independent of country and currency. */
export async function getLanguage(db: SQLiteDatabase): Promise<LanguagePreference> {
  return parseLanguagePreference(await getTextPreference(db, PREFERENCE_KEYS.language));
}

export function setLanguage(db: SQLiteDatabase, preference: LanguagePreference): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.language, preference);
}

/** Whether the three-slide tour before sign-in has been shown on this phone. It is shown once. */
export function getValueTourSeen(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.valueTourSeen, false);
}

export function setValueTourSeen(db: SQLiteDatabase): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.valueTourSeen, true);
}

/** Whether the note after the first save, naming the record pack and the backup, has been shown. It is shown once. */
export function getKeptNoteSeen(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.keptNoteSeen, false);
}

export function setKeptNoteSeen(db: SQLiteDatabase): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.keptNoteSeen, true);
}

/** Whether the soft "create an account" sheet after the first guest save has been shown. It is shown once. */
export function getAccountOfferSeen(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.accountOfferSeen, false);
}

export function setAccountOfferSeen(db: SQLiteDatabase): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.accountOfferSeen, true);
}

/** Random install id for the anonymous open counter. `null` until the first open is recorded. */
export function getInstallId(db: SQLiteDatabase): Promise<string | null> {
  return getTextPreference(db, PREFERENCE_KEYS.installId);
}

export function setInstallId(db: SQLiteDatabase, id: string): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.installId, id);
}

/** Calendar day (YYYY-MM-DD) of the last successful anonymous open ping. */
export function getAppOpenDay(db: SQLiteDatabase): Promise<string | null> {
  return getTextPreference(db, PREFERENCE_KEYS.appOpenDay);
}

export function setAppOpenDay(db: SQLiteDatabase, day: string): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.appOpenDay, day);
}

/** ISO time this phone first recorded an open. Written before any network call. */
export function getAppFirstOpenAt(db: SQLiteDatabase): Promise<string | null> {
  return getTextPreference(db, PREFERENCE_KEYS.appFirstOpenAt);
}

export function setAppFirstOpenAt(db: SQLiteDatabase, at: string): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.appFirstOpenAt, at);
}

/** ISO time of the last anonymous open ping attempt, successful or not. */
export function getAppOpenPingAt(db: SQLiteDatabase): Promise<string | null> {
  return getTextPreference(db, PREFERENCE_KEYS.appOpenPingAt);
}

export function setAppOpenPingAt(db: SQLiteDatabase, at: string): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.appOpenPingAt, at);
}

export type AppOpenPingStatus = 'pending' | 'sent' | 'failed';

export function parseAppOpenPingStatus(value: string | null): AppOpenPingStatus | null {
  return value === 'pending' || value === 'sent' || value === 'failed' ? value : null;
}

export function getAppOpenPingStatus(db: SQLiteDatabase): Promise<AppOpenPingStatus | null> {
  return getTextPreference(db, PREFERENCE_KEYS.appOpenPingStatus).then(parseAppOpenPingStatus);
}

export function setAppOpenPingStatus(db: SQLiteDatabase, status: AppOpenPingStatus): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.appOpenPingStatus, status);
}

function parseIdList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id !== '');
  } catch {
    return [];
  }
}

/** Item ids whose accessory card has already been answered. */
export async function getAccessoryAsked(db: SQLiteDatabase): Promise<string[]> {
  return parseIdList(await getTextPreference(db, PREFERENCE_KEYS.accessoryAsked));
}

export async function markAccessoryAsked(db: SQLiteDatabase, assetId: string): Promise<void> {
  const current = await getAccessoryAsked(db);
  if (current.includes(assetId)) return;
  await setTextPreference(db, PREFERENCE_KEYS.accessoryAsked, JSON.stringify([...current, assetId]));
}

/** One optional reminder to add an accessory after a purchase. `null` when none is waiting. */
export interface AccessoryNudge {
  assetId: string;
  /** When the reminder should fire, as an ISO timestamp. */
  fireAt: string;
  store: string;
  purchaseDate: string;
}

export function parseAccessoryNudge(raw: string | null): AccessoryNudge | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AccessoryNudge>;
    if (typeof parsed.assetId !== 'string' || parsed.assetId === '') return null;
    if (typeof parsed.fireAt !== 'string' || Number.isNaN(Date.parse(parsed.fireAt))) return null;
    if (typeof parsed.store !== 'string' || typeof parsed.purchaseDate !== 'string') return null;
    return {
      assetId: parsed.assetId,
      fireAt: parsed.fireAt,
      store: parsed.store,
      purchaseDate: parsed.purchaseDate,
    };
  } catch {
    return null;
  }
}

export async function getAccessoryNudge(db: SQLiteDatabase): Promise<AccessoryNudge | null> {
  return parseAccessoryNudge(await getTextPreference(db, PREFERENCE_KEYS.accessoryNudge));
}

export function setAccessoryNudge(db: SQLiteDatabase, nudge: AccessoryNudge): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.accessoryNudge, JSON.stringify(nudge));
}

export function clearAccessoryNudge(db: SQLiteDatabase): Promise<void> {
  return setTextPreference(db, PREFERENCE_KEYS.accessoryNudge, '');
}

/** Whether the store's rating prompt has already been asked for on this phone. It is asked once. */
export function getReviewAsked(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.reviewAsked, false);
}

/** True once sample items were removed, or once a real item made them leave. They are not loaded again. */
export function getSamplesDismissed(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.samplesDismissed, false);
}

export function setSamplesDismissed(db: SQLiteDatabase, dismissed: boolean): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.samplesDismissed, dismissed);
}

export function setReviewAsked(db: SQLiteDatabase): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.reviewAsked, true);
}

/** Account type, trade and crew belong to one account. The phone's lock, reminders and sync choice stay shared. */
const SCOPED_PREFERENCES = new Set<string>([
  PREFERENCE_KEYS.accountType,
  PREFERENCE_KEYS.businessTrade,
  PREFERENCE_KEYS.crewSize,
  PREFERENCE_KEYS.businessName,
]);

async function metaValue(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [key]);
  return row?.value ?? null;
}

/**
 * Reads a preference. Signed out, or for a preference that is not per account, it is the phone-wide value.
 * Signed in, it is that account's value. The account that first claimed this phone's unowned rows still sees the
 * value saved before accounts were separated, until it saves its own.
 */
async function readAccountPreference(db: SQLiteDatabase, key: string): Promise<string | null> {
  if (!SCOPED_PREFERENCES.has(key)) return metaValue(db, PREFIX + key);
  const user = await metaValue(db, ACTIVE_USER_KEY);
  if (!user) return metaValue(db, PREFIX + key);
  const own = await metaValue(db, `${PREFIX}${key}.${user}`);
  if (own !== null) return own;
  const holder = await metaValue(db, NULL_OWNER_KEY);
  return holder === user ? metaValue(db, PREFIX + key) : null;
}

async function writeAccountPreference(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  const user = SCOPED_PREFERENCES.has(key) ? await metaValue(db, ACTIVE_USER_KEY) : null;
  const storageKey = user ? `${PREFIX}${key}.${user}` : `${PREFIX}${key}`;
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [storageKey, value]);
}

/** What the owner uses Regista for: personal, business or both. Personal until they say otherwise. */
export async function getAccountType(db: SQLiteDatabase): Promise<AccountType> {
  const value = await readAccountPreference(db, PREFERENCE_KEYS.accountType);
  return value ? parseAccountType(value) : DEFAULT_ACCOUNT_TYPE;
}

export async function setAccountType(db: SQLiteDatabase, accountType: AccountType): Promise<void> {
  await writeAccountPreference(db, PREFERENCE_KEYS.accountType, accountType);
}

/** The trade a commercial plan was chosen for, or null until they answer. */
export async function getBusinessTrade(db: SQLiteDatabase): Promise<BusinessTrade | null> {
  const value = await readAccountPreference(db, PREFERENCE_KEYS.businessTrade);
  return value ? parseBusinessTrade(value) : null;
}

export async function setBusinessTrade(db: SQLiteDatabase, trade: BusinessTrade): Promise<void> {
  await writeAccountPreference(db, PREFERENCE_KEYS.businessTrade, trade);
}

const BUSINESS_NAME_MAX = 80;

/** The business or company name printed on spreadsheets and insurer packs. Blank until it is set. */
export async function getBusinessName(db: SQLiteDatabase): Promise<string> {
  const value = await readAccountPreference(db, PREFERENCE_KEYS.businessName);
  return value?.trim().slice(0, BUSINESS_NAME_MAX) ?? '';
}

export async function setBusinessName(db: SQLiteDatabase, name: string): Promise<void> {
  await writeAccountPreference(db, PREFERENCE_KEYS.businessName, name.trim().slice(0, BUSINESS_NAME_MAX));
}

/** Whether the business is one person or a bigger crew, or null until they answer. */
export async function getCrewSize(db: SQLiteDatabase): Promise<CrewSize | null> {
  const value = await readAccountPreference(db, PREFERENCE_KEYS.crewSize);
  return value ? parseCrewSize(value) : null;
}

export async function setCrewSize(db: SQLiteDatabase, crew: CrewSize): Promise<void> {
  await writeAccountPreference(db, PREFERENCE_KEYS.crewSize, crew);
}

export function setVaultLockRequired(db: SQLiteDatabase, required: boolean): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.vaultBiometricLock, required);
}

function parseTaxRateOverrides(raw: string | null): TaxRateOverrides {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const overrides: Record<string, number> = {};
    for (const [code, value] of Object.entries(parsed)) {
      const rate = typeof value === 'number' ? value : parseTaxRate(String(value));
      if (rate === null || rate < 0 || rate > 30) continue;
      overrides[code.toUpperCase()] = rate;
    }
    return overrides;
  } catch {
    return {};
  }
}

/** Saved default tax rates, keyed by currency. Missing currencies use the country preset. */
export async function getTaxRateOverrides(db: SQLiteDatabase): Promise<TaxRateOverrides> {
  return parseTaxRateOverrides(await getTextPreference(db, PREFERENCE_KEYS.taxRateOverrides));
}

/** Remembers a default rate the owner set in Settings for one currency. */
export async function setTaxRateOverride(db: SQLiteDatabase, currency: string, rate: number): Promise<void> {
  const current = { ...(await getTaxRateOverrides(db)) };
  current[currency.toUpperCase()] = rate;
  await setTextPreference(db, PREFERENCE_KEYS.taxRateOverrides, JSON.stringify(current));
}
