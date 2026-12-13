import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { useAutoSync } from '@/db/hooks';
import { setAutoSync } from '@/db/repositories/preferences';
import { errorMessage } from '@/lib/errorMessage';
import type { AccountUser } from '@/services/auth/authService';
import { runSync } from '@/services/sync/syncService';
import { describeSync } from '@/services/sync/syncStatus';

import { useSyncStatus } from './useSyncStatus';

/** The auto sync switch, what the last sync did, and a row to sync right now. */
export function SyncControls({ user }: { user: AccountUser }) {
  const db = useSQLiteContext();
  const state = useSyncStatus();
  const { data: autoSync } = useAutoSync();
  const [now, setNow] = useState(() => Date.now());

  // Keeps "Synced 3 minutes ago" honest while the screen stays open.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const change = (next: boolean) => {
    setAutoSync(db, next).catch((error: unknown) =>
      Alert.alert('Could not save', errorMessage(error))
    );
  };

  const isOn = autoSync ?? true;
  const status = isOn ? describeSync(state, now) : 'Off. Changes stay on this phone until you tap Sync now.';

  return (
    <>
      <SettingRow
        icon={{ ios: 'arrow.triangle.2.circlepath', android: 'sync' }}
        title="Auto sync"
        subtitle={status}
        subtitleTone={state.phase === 'error' && isOn ? 'danger' : 'default'}
        switchValue={isOn}
        onSwitch={change}
        switchDisabled={autoSync === undefined}
      />
      <SettingRow
        icon={{ ios: 'bolt', android: 'bolt' }}
        title="Sync now"
        onPress={() => void runSync(db, user)}
        loading={state.phase === 'syncing'}
      />
    </>
  );
}