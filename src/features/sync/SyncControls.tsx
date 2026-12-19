import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { useAutoSync, useBusinessProfile } from '@/db/hooks';
import { setAutoSync } from '@/db/repositories/preferences';
import { LIVE_SYNC_PLAN_LINE, planHasLiveSync } from '@/domain/subscription/liveSync';
import { offerPlanUpsell } from '@/features/subscription/offerPlanUpsell';
import { liveSyncUpsellCopy, seatUpsellKind, upsellGroup } from '@/features/subscription/planUpsell';
import { useEffectiveTierId, useLedger } from '@/features/subscription/usePlan';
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
  const ledger = useLedger();
  const profile = useBusinessProfile();
  const commercial = ledger === 'business' || profile.trade !== null || profile.crew !== null;
  const planKnown = tierId !== undefined;
  const liveSync = planHasLiveSync(tierId);
  const [now, setNow] = useState(() => Date.now());

  const offerLiveSyncPlan = () => {
    const kind = seatUpsellKind(commercial);
    offerPlanUpsell(true, liveSyncUpsellCopy(kind), upsellGroup(commercial));
  };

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
        switchValue={liveSync ? isOn : undefined}
        onSwitch={liveSync ? change : undefined}
        switchDisabled={!liveSync || autoSync === undefined}
        onPress={!liveSync && planKnown ? offerLiveSyncPlan : undefined}
      />
      <SettingRow
        icon={{ ios: 'bolt', android: 'bolt' }}
        title="Sync now"
        onPress={() => {
          if (liveSync) void runSync(db, user);
          else if (planKnown) offerLiveSyncPlan();
        }}
        loading={liveSync && state.phase === 'syncing'}
      />
    </>
  );
}