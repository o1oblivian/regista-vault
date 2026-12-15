import { useMemo, useSyncExternalStore } from 'react';

import {
  backupStatusFor,
  getBackupStatus,
  subscribeBackupStatus,
  type BackupStatusState,
} from '@/services/backup/backupStatus';

/** The shared backup status as `userId` should see it. Re-renders when the status changes. */
export function useBackupState(userId: string | null): BackupStatusState {
  const current = useSyncExternalStore(subscribeBackupStatus, getBackupStatus, getBackupStatus);
  return useMemo(() => backupStatusFor(current, userId), [current, userId]);
}
