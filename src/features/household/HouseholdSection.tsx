import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { PrimaryButton } from '@/components/PrimaryButton';
import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { useBusinessProfile } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';
import { useSettingsPanel } from '@/features/settings/SettingsAccordion';
import { InviteModal, type InviteKind } from '@/features/subscription/components/InviteModal';
import { offerPlanUpsell } from '@/features/subscription/offerPlanUpsell';
import { seatUpsellCopy, seatUpsellKind, upsellGroup } from '@/features/subscription/planUpsell';
import { useLedger } from '@/features/subscription/usePlan';
import { errorMessage } from '@/lib/errorMessage';
import { leaveHousehold } from '@/services/household/householdInviteService';
import { runSync } from '@/services/sync/syncService';

import { memberLine, seatsOpen } from './inviteMessage';
import { useHousehold } from './useHousehold';

/**
 * Who is linked to this household. Someone who already owns a household, or who already joined one as a
 * partner or technician, does not redeem another code. A partner or technician of this ledger can leave, and
 * the owner shares a code when a seat is open. The plan's seat count is the limit.
 */
export function HouseholdSection({ source }: { source: ReturnType<typeof useHousehold> }) {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const { household, hasMembership, problem, setProblem, loading, reload } = source;
  const ledger = useLedger();
  const profile = useBusinessProfile();
  const commercial = ledger === 'business' || profile.trade !== null || profile.crew !== null;
  const inviteKind: InviteKind = commercial ? 'technician' : 'partner';
  const [invite, setInvite] = useState<InviteKind | null>(null);
  const leavePanel = useSettingsPanel('leave-household');
  const [leaving, setLeaving] = useState(false);

  if (status !== 'signedIn' || !user) {
    return (
      <SettingGroup index={2} title="Household">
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
  const me = household?.members.find((member) => member.userId === user.id);
  const isOwner = me?.role === 'owner';
  const linkedGuest = me != null && me.role !== 'owner';
  const count = household
    ? `${household.members.length} of ${household.maxLinked} ${household.maxLinked === 1 ? 'account' : 'accounts'} linked.`
    : '';
  const footer = household
    ? isOwner && open > 0
      ? `${count} Another signed-in account can enter the code until the plan is full.`
      : count
    : 'Enter a code from the account that owns the household.';

  const leave = () => {
    if (!household || leaving) return;
    setLeaving(true);
    setProblem(null);
    void leaveHousehold(db, user, household.workspaceId)
      .then(() => runSync(db, user))
      .then(() => {
        leavePanel.close();
        reload();
      })
      .catch((error: unknown) => {
        setProblem(errorMessage(error));
      })
      .finally(() => setLeaving(false));
  };

  return (
    <>
      <SettingGroup index={2} title="Household" footer={problem ?? footer}>
        {household?.members.map((member) => {
          const line = memberLine(member, user.id);
          return (
            <SettingRow
              key={member.userId}
              icon={{ ios: 'person', android: 'person' }}
              title={line.title}
              subtitle={line.subtitle}
            />
          );
        })}
        {linkedGuest ? (
          <SettingRow
            icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }}
            title="Leave household"
            subtitle="Shared items stay with the household. This account keeps its own sign-in."
            expanded={leavePanel.expanded}
            onPress={leavePanel.toggle}
            loading={leaving && !leavePanel.expanded}
          >
            <PrimaryButton label="Leave household" variant="danger" onPress={leave} loading={leaving} />
          </SettingRow>
        ) : isOwner || hasMembership || (loading && !household) ? null : (
          <SettingRow
            icon={{ ios: 'number', android: 'pin' }}
            title="Enter invite code"
            subtitle="Link this account to a household ledger."
            onPress={() => router.push('/join')}
          />
        )}
        {isOwner && open > 0 ? (
          <SettingRow
            icon={{ ios: 'square.and.arrow.up', android: 'share' }}
            title={commercial ? 'Share a crew invite' : 'Share an invite'}
            subtitle={`${open} ${open === 1 ? 'seat' : 'seats'} still open on this plan.`}
            onPress={() => setInvite(inviteKind)}
          />
        ) : null}
        {isOwner && household && household.maxLinked <= 1 ? (
          <SettingRow
            icon={{ ios: 'person.badge.plus', android: 'person_add' }}
            title={commercial ? 'Add crew accounts' : 'Invite a partner'}
            subtitle={
              commercial
                ? 'Fleet adds unlimited crew seats and live sync on one ledger.'
                : 'Duo links a second account to this collection with live sync.'
            }
            onPress={() => {
              const kind = seatUpsellKind(commercial);
              offerPlanUpsell(true, seatUpsellCopy(kind), upsellGroup(commercial));
            }}
          />
        ) : null}
      </SettingGroup>
      <InviteModal kind={invite} onClose={() => setInvite(null)} />
    </>
  );
}
