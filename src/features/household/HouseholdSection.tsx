import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { useAuth } from '@/features/auth/AuthContext';
import { InviteModal, type InviteKind } from '@/features/subscription/components/InviteModal';
import { memberRoleLabel, seatsOpen } from '@/features/household/inviteMessage';
import { useSyncStatus } from '@/features/sync/useSyncStatus';
import { loadHousehold, type HouseholdSnapshot } from '@/services/householdInviteService';
import { activeWorkspaceId } from '@/services/workspaceService';

/**
 * Who is linked to this household, and a way for another signed-in account to enter a code.
 * The plan's seat count is the limit: Duo is the owner plus one partner.
 */
export function HouseholdSection() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const sync = useSyncStatus();
  const [household, setHousehold] = useState<HouseholdSnapshot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [invite, setInvite] = useState<InviteKind | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (status !== 'signedIn' || !user) {
        setHousehold(null);
        setProblem(null);
        return;
      }
      let active = true;
      setLoading(true);
      void activeWorkspaceId(db)
        .then((workspaceId) => (workspaceId ? loadHousehold(workspaceId) : null))
        .then((snapshot) => {
          if (!active) return;
          setHousehold(snapshot);
          setProblem(null);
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
    }, [db, status, user, sync.phase, sync.lastSyncedAt])
  );

  if (status !== 'signedIn' || !user) {
    return (
      <SettingGroup title="Household">
        <SettingRow
          icon={{ ios: 'person.2', android: 'group' }}
          title="Sign in to join a household"
          subtitle="Another account enters the invite code here after signing in."
          onPress={() => router.push('/account')}
        />
      </SettingGroup>
    );
  }

  const open = household ? seatsOpen(household.maxLinked, household.members.length) : 0;
  const isOwner = household?.members.some((member) => member.userId === user.id && member.role === 'owner') ?? false;
  const footer = household
    ? `${household.members.length} of ${household.maxLinked} accounts linked.${open > 0 ? ' Another signed-in account can enter the code until the plan is full.' : ''}`
    : 'Enter a code from the account that owns the household.';

  return (
    <>
      <SettingGroup title="Household" footer={problem ?? footer}>
        {household?.members.map((member) => {
          const role = memberRoleLabel(member.role);
          const title = member.displayName || member.deviceName || role;
          const detail = member.displayName ? member.deviceName : '';
          const subtitle = title === role && detail === '' ? undefined : [role, detail].filter((part) => part !== '').join(' · ');
          return (
            <SettingRow
              key={member.userId}
              icon={{ ios: 'person', android: 'person' }}
              title={title}
              subtitle={subtitle}
            />
          );
        })}
        <SettingRow
          icon={{ ios: 'number', android: 'pin' }}
          title="Enter invite code"
          subtitle="Link this account to a household ledger."
          onPress={() => router.push('/join')}
          loading={loading && !household}
        />
        {isOwner && open > 0 ? (
          <SettingRow
            icon={{ ios: 'square.and.arrow.up', android: 'share' }}
            title="Share an invite"
            subtitle={`${open} ${open === 1 ? 'seat' : 'seats'} still open on this plan.`}
            onPress={() => setInvite('partner')}
          />
        ) : null}
      </SettingGroup>
      <InviteModal kind={invite} onClose={() => setInvite(null)} />
    </>
  );
}
