import type { SQLiteDatabase } from 'expo-sqlite';

import { parseRatePayload, setRateTable, type RateTable } from '@/lib/exchange';
import { CURRENCY_OPTIONS } from '@/lib/money';

import { dbFirst, dbRun } from '../query';

const KEY = 'fx.rates';
const SOURCE = 'https://open.er-api.com/v6/latest/USD';
const REFRESH_AFTER_MS = 12 * 60 * 60 * 1000;
const SUPPORTED = CURRENCY_OPTIONS.map((option) => option.code);

interface Stored extends RateTable {
  fetchedAt: number;
}

function parseStored(text: string): Stored | null {
  try {
    const value = JSON.parse(text) as Partial<Stored>;
    if (typeof value.fetchedAt !== 'number' || typeof value.rates !== 'object' || value.rates === null) return null;
    return { asOf: value.asOf ?? null, rates: value.rates, fetchedAt: value.fetchedAt };
  } catch {
    return null;
  }
}

async function readStored(db: SQLiteDatabase): Promise<Stored | null> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [KEY]);
  return row ? parseStored(row.value) : null;
}

/** Puts the last saved rates in use. Called at start-up so converted prices are right from the first screen. */
export async function loadExchangeRates(db: SQLiteDatabase): Promise<void> {
  const stored = await readStored(db);
  if (stored) setRateTable({ asOf: stored.asOf, rates: stored.rates });
}

/**
 * Downloads fresh rates when the saved ones are over twelve hours old. Never throws: offline simply keeps the
 * rates already on the phone. Returns true when new rates were saved.
 */
export async function refreshExchangeRates(db: SQLiteDatabase, fetcher: typeof fetch = fetch, now = Date.now()): Promise<boolean> {
  try {
    const stored = await readStored(db);
    if (stored && now - stored.fetchedAt < REFRESH_AFTER_MS) return false;

    const response = await fetcher(SOURCE);
    if (!response.ok) return false;
    const table = parseRatePayload(await response.json(), SUPPORTED);
    if (!table) return false;

    setRateTable(table);
    const payload: Stored = { ...table, fetchedAt: now };
    // Written last so the screens that refresh on it already convert with the new rates.
    await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [KEY, JSON.stringify(payload)]);
    return true;
  } catch {
    return false;
  }
}

/** When the saved rates were published, or null while only the built-in fallback is available. */
export async function getRatesDate(db: SQLiteDatabase): Promise<string | null> {
  return (await readStored(db))?.asOf ?? null;
}
