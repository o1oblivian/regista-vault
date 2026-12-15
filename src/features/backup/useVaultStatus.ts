import { useEffect, useMemo, useState } from 'react';

import { useAutoSync, useLibraryCounts } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';
import { useSyncStatus } from '@/features/sync/useSyncStatus';
import { describeVaultStatus, type VaultStatus } from '@/services/backup/vaultStatus';

import { useBackupState } from './useBackupState';

export interface VaultStatusView extends VaultStatus {
  signedIn: boolean;
  /** The signed-in account's id, for the backup check. null when signed out. */
  userId: string | null;
  /** True while the app is still working out whether someone is signed in. Show nothing yet. */
  loading: boolean;
}

/** Where the vault is kept and whether it is being looked after, kept fresh while the screen stays open. */
export function useVaultStatus(): VaultStatusView {
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn' && user !== null;
  const userId = signedIn ? user.id : null;
  const sync = useSyncStatus();
  const { data: autoSync } = useAutoSync();
  const { data: counts } = useLibraryCounts();
  const backup = useBackupState(userId);
  const [now, setNow] = useState(() => Date.now());

  // Keeps "Synced 3 minutes ago" honest while the screen stays open.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const described = useMemo(
    () =>
      describeVaultStatus({
        signedIn,
        autoSync: autoSync ?? true,
        sync,
        lastBackupAt: backup.lastBackupAt,
        backupProblem: backup.problem,
        itemCount: counts?.assets ?? 0,
        now,
      }),
    [signedIn, autoSync, sync, backup.lastBackupAt, backup.problem, counts?.assets, now]
  );

  return { ...described, signedIn, userId, loading: status === 'loading' };
}
