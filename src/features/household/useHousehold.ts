import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import {
  coveringPlanRow,
  hasHouseholdMembership,
  sharedHouseholdId,
} from '@/features/subscription/householdEntitlement';
import { publishHouseholdMemberships, useHouseholdTier } from '@/features/subscription/householdEntitlementStore';
import { inheritedPlanLabel, readInheritedTier } from '@/features/subscription/inheritedPlan';
import { errorMessage } from '@/lib/errorMessage';
import { cacheHousehold, readCachedHousehold } from '@/services/household/householdCache';
import {
  loadHousehold,
  loadMemberPlans,
  type HouseholdSnapshot,
  type MemberPlan,
} from '@/services/household/householdInviteService';
import { syncWorkspace } from '@/services/sync/syncEngine';
import { activeWorkspaceId, adoptWorkspace } from '@/services/sync/workspaceService';

/** The household this phone is syncing, refreshed whenever Settings is opened again. */
export function useHousehold() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const [household, setHousehold] = useState<HouseholdSnapshot | null>(null);
  const [coveringPlan, setCoveringPlan] = useState<{ title: string; subtitle: string } | null>(null);
  const inheritedTier = useHouseholdTier();
  const [hasMembership, setHasMembership] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((current) => current + 1), []);

  useFocusEffect(
    useCallback(() => {
      if (status !== 'signedIn' || !user) {
        setHousehold(null);
        setCoveringPlan(null);
        setHasMembership(false);
        setProblem(null);
        return;
      }
      let active = true;
      setLoading(true);
      const userId = user.id;
      void readInheritedTier(db, userId).then((tierId) => {
        if (!active) return;
        const label = inheritedPlanLabel(tierId);
        if (label) setCoveringPlan(label);
      });
      void Promise.all([
        activeWorkspaceId(db),
        loadMemberPlans(userId).then(
          (plans) => ({ plans, error: null as string | null }),
          (error: unknown) => ({ plans: null as MemberPlan[] | null, error: errorMessage(error) }),
        ),
      ])
        .then(async ([activeId, membership]) => {
          if (!active) return;
          if (membership.plans) {
            setCoveringPlan(coveringPlanRow(membership.plans));
            setHasMembership(hasHouseholdMembership(membership.plans));
            publishHouseholdMemberships(userId, membership.plans);
          }
          const sharedId = membership.plans ? sharedHouseholdId(membership.plans) : null;
          const workspaceId = sharedId ?? activeId;
          if (sharedId && sharedId !== activeId) {
            await adoptWorkspace(db, userId, sharedId);
            void syncWorkspace(db, sharedId).catch((error: unknown) => {
              console.warn('Could not sync the linked household', error);
            });
          }
          if (!active) return;
          if (!workspaceId) {
            setHousehold(null);
            setProblem(membership.error);
            return;
          }
          try {
            const snapshot = await loadHousehold(workspaceId);
            if (!active) return;
            setHousehold(snapshot);
            void cacheHousehold(db, snapshot).catch((error: unknown) => {
              console.warn('Could not store the household roster', error);
            });
          } catch (error) {
            if (!active) return;
            setHousehold(await readCachedHousehold(db, workspaceId));
            setProblem(membership.error ?? (errorMessage(error)));
            return;
          }
          setProblem(membership.error);
        })
        .catch((error: unknown) => {
          if (!active) return;
          setHousehold(null);
          setProblem(errorMessage(error));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `tick` is not read inside; bumping it is how reload() re-runs this.
    }, [db, status, user, tick])
  );

  const sharedPlan = coveringPlan ?? inheritedPlanLabel(inheritedTier ?? null);
  return { household, coveringPlan: sharedPlan, hasMembership, problem, setProblem, loading, reload };
}
