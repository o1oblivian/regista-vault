import type { SQLiteDatabase } from 'expo-sqlite';

import { createBackupScheduler } from './backupSchedule';
import { getBackupStatus, resetBackupStatus, setBackupStatus } from './backupStatus';
import { backupErrorMessage, backupNow, getBackupInfo, type BackupResult } from './backupService';

let checking: Promise<void> | null = null;
let database: SQLiteDatabase | null = null;
let flight: Promise<BackupResult> | null = null;

const scheduler = createBackupScheduler(async (userId) => {
  const db = database;
  if (!db) return;
  try {
    await upload(db, userId, false);
  } catch {
    // `upload` already records the failure on the shared status. The owner can tap Back up now.
  }
});

/**
 * Asks the server when the last backup was and puts the answer in the shared status. Several screens can ask at
 * once; one request answers them all. Pass null when nobody is signed in to clear the status.
 */
export function refreshBackupStatus(userId: string | null): Promise<void> {
  if (userId === null) {
    resetBackupStatus(null);
    return Promise.resolve();
  }
  const current = getBackupStatus();
  if (current.userId !== userId) resetBackupStatus(userId);
  else if (current.lastBackupAt !== undefined && current.problem === null) return Promise.resolve();
  if (checking) return checking;

  checking = getBackupInfo(userId)
    .then(
      (info) => {
        if (getBackupStatus().userId === userId) setBackupStatus({ lastBackupAt: info.lastBackupAt, problem: null });
      },
      (error: unknown) => {
        if (getBackupStatus().userId === userId) setBackupStatus({ lastBackupAt: null, problem: backupErrorMessage(error) });
      }
    )
    .finally(() => {
      checking = null;
    });
  return checking;
}

/**
 * A signed-in edit of an item, photo, receipt, warranty or other document. The "Back up now" line updates
 * at once, and the upload itself waits until the edits pause so a burst is one request.
 */
export function noteVaultEdited(db: SQLiteDatabase, userId: string): void {
  database = db;
  if (getBackupStatus().userId !== userId) resetBackupStatus(userId);
  setBackupStatus({ lastBackupAt: Date.now(), problem: null });
  scheduler.push(userId);
}

/** Drops a backup that was waiting. Used on sign-out, and before a manual backup so it is not uploaded twice. */
export function cancelScheduledBackup(): void {
  scheduler.cancel();
}

async function upload(db: SQLiteDatabase, userId: string, showBusy: boolean): Promise<BackupResult> {
  if (flight) return flight;
  if (getBackupStatus().userId !== userId) resetBackupStatus(userId);
  if (showBusy) setBackupStatus({ busy: true });
  const work = (async () => {
    try {
      const result = await backupNow(db, userId);
      if (getBackupStatus().userId === userId) setBackupStatus({ lastBackupAt: Date.now(), problem: null });
      return result;
    } catch (error) {
      if (getBackupStatus().userId === userId) setBackupStatus({ problem: backupErrorMessage(error) });
      throw error;
    } finally {
      if (showBusy) setBackupStatus({ busy: false });
      flight = null;
    }
  })();
  flight = work;
  return work;
}

/** Backs the vault up, keeps the shared status honest while it runs, and returns what was saved. Throws on failure. */
export async function runBackup(db: SQLiteDatabase, userId: string): Promise<BackupResult> {
  database = db;
  // A backup already running does not include edits that arrived after it started, so leave the
  // waiting one in place. Otherwise upload what is on the phone now and drop the waiting copy.
  if (!flight) cancelScheduledBackup();
  return upload(db, userId, true);
}
