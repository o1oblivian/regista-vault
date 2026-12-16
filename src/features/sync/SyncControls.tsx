import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { useAutoSync } from '@/db/hooks';
import { setAutoSync } from '@/db/repositories/preferences';
import { LIVE_SYNC_PLAN_LINE, planHasLiveSync } from '@/domain/subscription/liveSync';
import { useEffectiveTierId } from '@/features/subscription/usePlan';
import { errorMessage } from '@/lib/errorMessage';
import type { AccountUser } from '@/services/auth/authService';
import { runSync } from '@/services/sync/syncService';
import { describeSync } from '@/services/sync/syncStatus';

import { useSyncStatus } from './useSyncStatus';

/** Live sync across devices for a household or crew, and a row to sync right now. */
export function SyncControls({ user }: { user: AccountUser }) {
  const db = useSQLiteContext();
  const state = useSyncStatus();
  const { data: autoSync } = useAutoSync();
  const tierId = useEffectiveTierId();
  const planKnown = tierId !== undefined;
  const liveSync = planHasLiveSync(tierId);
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

  const isOn = liveSync && (autoSync ?? true);
  const status = !planKnown
    ? 'Checking your plan…'
    : liveSync
      ? isOn
        ? describeSync(state, now)
        : 'Off. Changes stay on this phone until you tap Sync now.'
      : LIVE_SYNC_PLAN_LINE;

  return (
    <>
      <SettingRow
        icon={{ ios: 'arrow.triangle.2.circlepath', android: 'sync' }}
        title="Live multi-device sync"
        subtitle={status}
        subtitleTone={state.phase === 'error' && isOn ? 'danger' : 'default'}
        switchValue={isOn}
        onSwitch={liveSync ? change : undefined}
        switchDisabled={!liveSync || autoSync === undefined}
        muted={!liveSync}
      />
      <SettingRow
        icon={{ ios: 'bolt', android: 'bolt' }}
        title="Sync now"
        onPress={() => {
          if (liveSync) void runSync(db, user);
        }}
        loading={liveSync && state.phase === 'syncing'}
        muted={!liveSync}
      />
    </>
  );
}