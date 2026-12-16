import { addDatabaseChangeListener, useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import { cancelScheduledBackup, noteVaultEdited } from '@/services/backup/backupController';

/** Tables whose rows are the item, its photos, and its receipts, warranties and other documents. */
const BACKUP_TABLES = new Set(['assets', 'asset_photos', 'documents']);

/**
 * Renders nothing. While someone is signed in, a change to an item, photo, receipt, warranty or document
 * marks the backup as just done and uploads it once the edits pause. Signed-out phones are left alone.
 */
export function BackupRunner() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const userId = status === 'signedIn' ? (user?.id ?? null) : null;

  useEffect(() => {
    if (!userId) {
      cancelScheduledBackup();
      return;
    }
    const changes = addDatabaseChangeListener(({ tableName }) => {
      if (!BACKUP_TABLES.has(tableName)) return;
      noteVaultEdited(db, userId);
    });
    return () => {
      changes.remove();
      cancelScheduledBackup();
    };
  }, [db, userId]);

  return null;
}
