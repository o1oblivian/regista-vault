import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import { coveringPlanRow, hasHouseholdMembership, sharedHouseholdId } from '@/features/subscription/householdEntitlement';
import { publishHouseholdMemberships } from '@/features/subscription/householdEntitlementStore';
import { loadHousehold, loadMemberPlans, type HouseholdSnapshot, type MemberPlan } from '@/services/householdInviteService';
import { syncWorkspace } from '@/services/syncEngine';
import { activeWorkspaceId, adoptWorkspace } from '@/services/workspaceService';

/** The household this phone is syncing, refreshed whenever Settings is opened again. */
export function useHousehold() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const [household, setHousehold] = useState<HouseholdSnapshot | null>(null);
  const [coveringPlan, setCoveringPlan] = useState<{ title: string; subtitle: string } | null>(null);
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
      void Promise.all([
        activeWorkspaceId(db),
        loadMemberPlans(userId).then(
          (plans) => ({ plans, error: null as string | null }),
          (error: unknown) => ({ plans: null as MemberPlan[] | null, error: error instanceof Error ? error.message : String(error) }),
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
          setHousehold(workspaceId ? await loadHousehold(workspaceId) : null);
          setProblem(membership.error);
        })
        .catch((error: unknown) => {
          if (!active) return;
          setHousehold(null);
          setProblem(error instanceof Error ? error.message : String(error));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [db, status, user, tick])
  );

  return { household, coveringPlan, hasMembership, problem, setProblem, loading, reload };
}
