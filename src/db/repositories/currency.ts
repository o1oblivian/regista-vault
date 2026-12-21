import type { SQLiteDatabase } from 'expo-sqlite';

import { currencyFromDevice } from '@/lib/localeCurrency';
import { DEFAULT_CURRENCY, getActiveCurrency, isSupportedCurrency, setActiveCurrency } from '@/lib/money';

import { dbFirst, dbRun, dbTransaction } from '../query';

const KEY = 'pref.currency';

async function savedCurrency(db: SQLiteDatabase): Promise<string | null> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [KEY]);
  return row && isSupportedCurrency(row.value) ? row.value : null;
}

/** The owner's currency, or Australian dollars until one is chosen or detected. */
export async function getCurrency(db: SQLiteDatabase): Promise<string> {
  return (await savedCurrency(db)) ?? DEFAULT_CURRENCY;
}

/** Reads the saved currency into the formatter. Called once at start-up, before any screen shows a price. */
export async function loadActiveCurrency(db: SQLiteDatabase): Promise<void> {
  setActiveCurrency(await getCurrency(db));
}

/** The currency of the country the phone is set to, when Regista offers it. */
export async function deviceCurrency(): Promise<string | null> {
  try {
    const { getCalendars, getLocales } = await import('expo-localization');
    return currencyFromDevice(getLocales(), getCalendars()[0]?.timeZone);
  } catch {
    return null;
  }
}

/** First launch only: with nothing saved, take the phone's own currency so most people never open Settings. */
export async function adoptDeviceCurrency(db: SQLiteDatabase, detected?: string | null): Promise<void> {
  if ((await savedCurrency(db)) !== null) return;
  await changeCurrency(db, (detected === undefined ? await deviceCurrency() : detected) ?? DEFAULT_CURRENCY);
}

/**
 * Sets the owner's home currency: prices are shown in it, converted from whatever each item was bought in at the
 * current exchange rate, and new items are entered in it. Nothing stored is changed, so switching back is exact.
 */
export async function changeCurrency(db: SQLiteDatabase, code: string): Promise<void> {
  if (!isSupportedCurrency(code)) throw new Error('That currency is not available.');

  const previous = getActiveCurrency();
  try {
    await dbTransaction(db, async () => {
      await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [KEY, code]);
      // Set before the commit so the screens that refresh on it already format in the new currency.
      setActiveCurrency(code);
    });
  } catch (error) {
    setActiveCurrency(previous);
    throw error;
  }
}
