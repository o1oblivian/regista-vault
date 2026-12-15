import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect } from 'react';
import { Alert } from 'react-native';

import { haptics } from '@/lib/haptics';
import { refreshBackupStatus, runBackup } from '@/services/backup/backupController';
import { describeBackupResult } from '@/services/backup/backupCopy';
import { backupErrorMessage } from '@/services/backup/backupService';

import { useBackupState } from './useBackupState';

export const SIGN_IN_FOR_BACKUP = 'Sign in to enable cloud backup.';

/**
 * Last-backup state for `userId`, plus the one "back up now" action every button shares. It checks the server once
 * when it first mounts for an account, and tells the owner what was saved, or what was not, when the backup ends.
 */
export function useVaultBackup(userId: string | null) {
  const db = useSQLiteContext();
  const state = useBackupState(userId);

  useEffect(() => {
    void refreshBackupStatus(userId);
  }, [userId]);

  const backUp = useCallback(async () => {
    if (!userId) {
      Alert.alert('Cloud backup', SIGN_IN_FOR_BACKUP);
      return;
    }
    if (state.busy) return;
    try {
      const result = await runBackup(db, userId);
      haptics.success();
      const summary = describeBackupResult({
        items: result.items,
        filesSaved: result.filesUploaded + result.filesAlreadySaved,
        filesMissing: result.filesMissing,
        filesFailed: result.filesFailed,
        fileError: result.fileError,
      });
      Alert.alert(summary.title, summary.message);
    } catch (error) {
      Alert.alert('Could not back up', backupErrorMessage(error));
    }
  }, [db, state.busy, userId]);

  return { ...state, backUp };
}
