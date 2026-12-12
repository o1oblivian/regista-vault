import type { SQLiteDatabase } from 'expo-sqlite';

import { prepareConnection, runMigrations } from './connection';
import { MIGRATIONS } from './migrations';
import { purgeExpiredBin } from './repositories/binPurge';
import { adoptDeviceCurrency, loadActiveCurrency } from './repositories/currency';
import { loadExchangeRates, refreshExchangeRates } from './repositories/exchangeRates';
import { restoreSampleOriginals } from './repositories/sampleCurrency';
import { seedIfNeeded } from './seed';

export const DATABASE_NAME = 'gear-os.db';

export { DATABASE_VERSION, MIGRATIONS } from './migrations';

/**
 * `SQLiteProvider` onInit handler. Runs once per opened connection:
 * connection setup first (busy timeout, WAL, foreign keys), then any pending migrations.
 * A library starts empty. An older install loses the showcase collection once. Every bridge
 * call is wrapped in `withTimeout`, and lock contention is waited out rather than reported
 * as a startup failure.
 */
export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  await prepareConnection(db);
  await runMigrations(db, MIGRATIONS);

  // Prices are formatted in the owner's currency, so it is read before the first screen draws.
  try {
    await loadActiveCurrency(db);
  } catch (error) {
    console.warn('Could not read the saved currency', error);
  }

  // Clearing the old showcase is a nicety: if it fails the app must still start, and it retries next launch.
  try {
    await seedIfNeeded(db);
    await adoptDeviceCurrency(db);
  } catch (error) {
    console.warn('Could not clear the showcase collection', error);
  }

  try {
    await restoreSampleOriginals(db);
  } catch (error) {
    console.warn('Could not restore the sample prices', error);
  }

  // Exchange rates: the saved ones are used straight away, and fresh ones are fetched in the background.
  try {
    await loadExchangeRates(db);
  } catch (error) {
    console.warn('Could not read the saved exchange rates', error);
  }
  void refreshExchangeRates(db);

  // Housekeeping: items left in the bin past the retention period go for good. Never blocks startup.
  try {
    await purgeExpiredBin(db);
  } catch (error) {
    console.warn('Could not clear the expired bin', error);
  }
}
