import type { SQLiteDatabase } from 'expo-sqlite';

import { getBackupStatus, resetBackupStatus, setBackupStatus } from './backupStatus';
import { backupErrorMessage, backupNow, getBackupInfo, type BackupResult } from './backupService';

let checking: Promise<void> | null = null;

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

/** Backs the vault up, keeps the shared status honest while it runs, and returns what was saved. Throws on failure. */
export async function runBackup(db: SQLiteDatabase, userId: string): Promise<BackupResult> {
  if (getBackupStatus().userId !== userId) resetBackupStatus(userId);
  setBackupStatus({ busy: true });
  try {
    const result = await backupNow(db, userId);
    setBackupStatus({ lastBackupAt: Date.now(), problem: null });
    return result;
  } finally {
    setBackupStatus({ busy: false });
  }
}
