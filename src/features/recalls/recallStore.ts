import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';

import { DIRECT_SOURCES, fetchRecalls, type FetchLike, type GlobalFeedSource } from './recallFeeds';
import { ALL_SOURCES, type Recall, type RecallSource } from './recalls';

const LIST_KEY = 'recalls:list';
const DISMISSED_KEY = 'recalls:dismissed';
const ACKNOWLEDGED_KEY = 'recalls:acknowledged';
const NOTIFIED_KEY = 'recalls:notified';

/** A saved list this young is shown without asking the network again, unless the owner pulls to refresh. */
export const FRESH_MS = 24 * 60 * 60 * 1000;
/** How old the saved list may get before the app opens, or a background run, fetches it again. */
export const MONITOR_MS = 3 * 60 * 60 * 1000;
/** Newest recalls kept on the device, so the saved list stays small. */
const KEEP = 2000;
/** Newest pairs kept in each key set (dismissed, acknowledged, notified). */
const KEY_SET_LIMIT = 5000;

export interface SavedRecalls {
  recalls: Recall[];
  /** Epoch ms of the last successful fetch, or null when nothing was ever fetched. */
  checkedAt: number | null;
  sources: RecallSource[];
}

const EMPTY: SavedRecalls = { recalls: [], checkedAt: null, sources: [] };

/** Reads the saved list's stored JSON. Anything unreadable is an empty list. */
export function parseSaved(raw: string | undefined | null): SavedRecalls {
  try {
    const data = JSON.parse(raw ?? 'null') as Partial<SavedRecalls> | null;
    if (!data || !Array.isArray(data.recalls)) return EMPTY;
    return {
      recalls: data.recalls.filter((r): r is Recall => typeof r?.id === 'string' && typeof r.title === 'string'),
      checkedAt: typeof data.checkedAt === 'number' ? data.checkedAt : null,
      sources: Array.isArray(data.sources) ? data.sources : [],
    };
  } catch {
    return EMPTY;
  }
}

/** Reads a stored JSON list of keys into a set. Anything unreadable is an empty set. */
export function parseKeySet(raw: string | undefined | null): Set<string> {
  try {
    const list = JSON.parse(raw ?? '[]') as unknown;
    return new Set(Array.isArray(list) ? list.filter((entry): entry is string => typeof entry === 'string') : []);
  } catch {
    return new Set();
  }
}

export async function loadSavedRecalls(db: SQLiteDatabase): Promise<SavedRecalls> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [LIST_KEY]);
  return parseSaved(row?.value);
}

/** Per-account storage key, so two people on one phone keep their own dismissed, acknowledged and notified pairs. */
async function keySetStorageKey(db: SQLiteDatabase, base: string): Promise<string> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', ['account.active_user']);
  return row?.value ? `${base}:${row.value}` : base;
}

async function loadKeySet(db: SQLiteDatabase, base: string): Promise<Set<string>> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [await keySetStorageKey(db, base)]);
  return parseKeySet(row?.value);
}

async function addToKeySet(db: SQLiteDatabase, base: string, keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  const current = await loadKeySet(db, base);
  for (const key of keys) current.add(key);
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [
    await keySetStorageKey(db, base),
    JSON.stringify([...current].slice(-KEY_SET_LIMIT)),
  ]);
}

/** Pairs (`assetId:recallId`) the owner marked "not my item". They never show again. */
export const loadDismissed = (db: SQLiteDatabase) => loadKeySet(db, DISMISSED_KEY);
export const dismissMatch = (db: SQLiteDatabase, key: string) => addToKeySet(db, DISMISSED_KEY, [key]);

/** Pairs the owner has seen and accepted. They leave the alert banners but stay on the Recall Watch screen. */
export const loadAcknowledged = (db: SQLiteDatabase) => loadKeySet(db, ACKNOWLEDGED_KEY);
export const acknowledgeMatches = (db: SQLiteDatabase, keys: readonly string[]) => addToKeySet(db, ACKNOWLEDGED_KEY, keys);

/** Pairs a system notification was already sent for, so a recall is announced once. */
export const loadNotified = (db: SQLiteDatabase) => loadKeySet(db, NOTIFIED_KEY);
export const markNotified = (db: SQLiteDatabase, keys: readonly string[]) => addToKeySet(db, NOTIFIED_KEY, keys);

/** The stored text behind the screens' live view of recalls. Parsing happens where it is memoised. */
export interface RecallRaw {
  list: string | null;
  dismissed: string | null;
  acknowledged: string | null;
}

export async function loadRecallRaw(db: SQLiteDatabase): Promise<RecallRaw> {
  const value = async (key: string) =>
    (await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [key]))?.value ?? null;
  return {
    list: await value(LIST_KEY),
    dismissed: await value(await keySetStorageKey(db, DISMISSED_KEY)),
    acknowledged: await value(await keySetStorageKey(db, ACKNOWLEDGED_KEY)),
  };
}

export function isStale(saved: SavedRecalls, now: number, maxAgeMs: number = FRESH_MS): boolean {
  return saved.checkedAt === null || now - saved.checkedAt > maxAgeMs;
}

export type RefreshOutcome =
  /** Fetched and saved. `missing` lists sources that did not answer this time. */
  | { kind: 'updated'; saved: SavedRecalls; missing: RecallSource[] }
  /** Nothing could be fetched; the previous list is unchanged. */
  | { kind: 'offline'; saved: SavedRecalls };

/**
 * Fetches the notices and saves the result. A source that did not answer keeps its previously saved entries, so one
 * blocked feed never erases another's data. If nothing answers, the saved list is returned untouched.
 *
 * With a `globalFeed`, every agency is expected and `missing` names those that did not answer; without one only the
 * agencies the phone can read directly are expected.
 */
export async function refreshRecalls(
  db: SQLiteDatabase,
  today: string,
  now: number,
  fetchImpl?: FetchLike,
  globalFeed?: GlobalFeedSource
): Promise<RefreshOutcome> {
  const previous = await loadSavedRecalls(db);
  const fetched = await fetchRecalls(today, fetchImpl, globalFeed);
  if (fetched.reached.length === 0) return { kind: 'offline', saved: previous };

  const kept = previous.recalls.filter((recall) => !fetched.reached.includes(recall.source));
  const merged = [...fetched.recalls, ...kept]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, KEEP);
  const sources = [...new Set([...fetched.reached, ...previous.sources])];
  const saved: SavedRecalls = { recalls: merged, checkedAt: now, sources };
  try {
    await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [LIST_KEY, JSON.stringify(saved)]);
  } catch {
    // Saving is a convenience; the fetched list is still returned for this session.
  }
  const expected: readonly RecallSource[] = globalFeed ? ALL_SOURCES : DIRECT_SOURCES;
  const missing = expected.filter((source) => !fetched.reached.includes(source));
  return { kind: 'updated', saved, missing };
}
