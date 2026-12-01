import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useAssets, useMaintenanceItems } from '@/db/hooks';
import type { Asset, MaintenanceItem } from '@/types/asset';

import { buildReminderPlan, type PlannedReminder } from './reminderPlan';

const NO_ASSETS: Asset[] = [];
const NO_MAINTENANCE: MaintenanceItem[] = [];

/** Changes each time the app returns to the foreground, so "now" never goes stale after a long background. */
function useForegroundTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTick((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);
  return tick;
}

/** The reminders implied by the current collection, rebuilt whenever the data or the day changes. */
export function useReminderPlan(): PlannedReminder[] {
  const { data: assets } = useAssets();
  const { data: maintenance } = useMaintenanceItems();
  const tick = useForegroundTick();

  return useMemo(
    () => buildReminderPlan({ assets: assets ?? NO_ASSETS, maintenance: maintenance ?? NO_MAINTENANCE, now: new Date() }),
    // `tick` is read only to refresh `now`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assets, maintenance, tick]
  );
}
