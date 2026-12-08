import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';

import { fetchRecalls, type FetchLike } from './recallFeeds';
import type { Recall, RecallSource } from './recalls';

const LIST_KEY = 'recalls:list';
const DISMISSED_KEY = 'recalls:dismissed';
/** A saved list this young is shown without asking the network again, unless the owner pulls to refresh. */
export const FRESH_MS = 24 * 60 * 60 * 1000;
/** Newest recalls kept on the device, so the saved list stays small. */
const KEEP = 1500;

export interface SavedRecalls {
  recalls: Recall[];
  /** Epoch ms of the last successful fetch, or null when nothing was ever fetched. */
  checkedAt: number | null;
  sources: RecallSource[];
}

const EMPTY: SavedRecalls = { recalls: [], checkedAt: null, sources: [] };

function parseSaved(raw: string | undefined): SavedRecalls {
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

export async function loadSavedRecalls(db: SQLiteDatabase): Promise<SavedRecalls> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [LIST_KEY]);
  return parseSaved(row?.value);
}

async function dismissedStorageKey(db: SQLiteDatabase): Promise<string> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', ['account.active_user']);
  return row?.value ? `${DISMISSED_KEY}:${row.value}` : DISMISSED_KEY;
}

export async function loadDismissed(db: SQLiteDatabase): Promise<Set<string>> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [await dismissedStorageKey(db)]);
  try {
    const list = JSON.parse(row?.value ?? '[]') as unknown;
    return new Set(Array.isArray(list) ? list.filter((entry): entry is string => typeof entry === 'string') : []);
  } catch {
    return new Set();
  }
}

export async function dismissMatch(db: SQLiteDatabase, key: string): Promise<void> {
  const current = await loadDismissed(db);
  current.add(key);
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [
    await dismissedStorageKey(db),
    JSON.stringify([...current]),
  ]);
}

export function isStale(saved: SavedRecalls, now: number): boolean {
  return saved.checkedAt === null || now - saved.checkedAt > FRESH_MS;
}

export type RefreshOutcome =
  /** Fetched and saved. `missing` lists sources that did not answer this time. */
  | { kind: 'updated'; saved: SavedRecalls; missing: RecallSource[] }
  /** Nothing could be fetched; the previous list is unchanged. */
  | { kind: 'offline'; saved: SavedRecalls };

/**
 * Fetches both feeds and saves the result. A source that did not answer keeps its previously saved entries, so one
 * blocked feed never erases the other's data. If neither answers, the saved list is returned untouched.
 */
export async function refreshRecalls(
  db: SQLiteDatabase,
  today: string,
  now: number,
  fetchImpl?: FetchLike
): Promise<RefreshOutcome> {
  const previous = await loadSavedRecalls(db);
  const fetched = await fetchRecalls(today, fetchImpl);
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
  const missing = (['cpsc', 'accc'] as const).filter((source) => !fetched.reached.includes(source));
  return { kind: 'updated', saved, missing };
}
