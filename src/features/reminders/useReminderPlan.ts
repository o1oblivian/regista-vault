import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';

import {
  useAccessoryNudge,
  useAssetsIncludingVault,
  useMaintenanceIncludingVault,
  useReminderOverrides,
  useReminderSchedule,
  useWarrantyReminderLeads,
} from '@/db/hooks';
import { DEFAULT_SCHEDULE } from '@/domain/reminders/reminderSchedule';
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

export interface ReminderPlanState {
  plan: PlannedReminder[];
  /** False until the collection and the schedule have loaded. A plan built before then is not worth applying. */
  ready: boolean;
  /** Services still waiting, so settings left over for finished ones can be tidied. */
  pendingServiceIds: ReadonlySet<string>;
}

/**
 * Vault items are included even while it is locked, or locking would cancel their reminders. The plan never names them.
 * The reminders implied by the current collection and the owner's schedule, rebuilt whenever either changes.
 */
export function useReminderPlanState(): ReminderPlanState {
  const { data: assets } = useAssetsIncludingVault();
  const { data: maintenance } = useMaintenanceIncludingVault();
  const { data: schedule } = useReminderSchedule();
  const { data: overrides } = useReminderOverrides();
  const { data: warrantyLeads } = useWarrantyReminderLeads();
  const { data: accessoryNudge } = useAccessoryNudge();
  const tick = useForegroundTick();
  const ready =
    assets !== undefined &&
    maintenance !== undefined &&
    schedule !== undefined &&
    overrides !== undefined &&
    warrantyLeads !== undefined &&
    accessoryNudge !== undefined;

  return useMemo(
    () => ({
      ready,
      plan: buildReminderPlan({
        assets: assets ?? NO_ASSETS,
        maintenance: maintenance ?? NO_MAINTENANCE,
        now: new Date(),
        schedule: schedule ?? DEFAULT_SCHEDULE,
        overrides,
        warrantyLeads,
        platform: Platform.OS === 'android' ? 'android' : 'ios',
        accessoryNudge,
      }),
      pendingServiceIds: new Set((maintenance ?? NO_MAINTENANCE).filter((item) => !item.completedDate).map((item) => item.id)),
    }),
    // `tick` is read only to refresh `now`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, assets, maintenance, schedule, overrides, warrantyLeads, accessoryNudge, tick]
  );
}

export function useReminderPlan(): PlannedReminder[] {
  return useReminderPlanState().plan;
}
