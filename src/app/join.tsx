import * as Device from 'expo-device';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { dbFirst } from '@/db/query';
import { FormField } from '@/features/assets/form/components/FormField';
import { useAuth } from '@/features/auth/AuthContext';
import {
  INVITE_CODE_LENGTH,
  inviteCode,
  inviteCodeDraft,
  redemptionIsInactive,
  savedDeviceName,
  type InviteRole,
} from '@/features/household/inviteMessage';
import { refreshHouseholdEntitlement } from '@/features/subscription/householdEntitlementStore';
import { errorMessage } from '@/lib/errorMessage';
import {
  inviteRedemptionStatus,
  linkJoinedHousehold,
  redeemInvite,
  type InviteRedemption,
} from '@/services/household/householdInviteService';

/** How many items on this phone have never been synced, and so join the household's shared records on linking. */
async function unsyncedItemCount(db: SQLiteDatabase): Promise<number> {
  const row = await dbFirst<{ total: number }>(
    db,
    "SELECT COUNT(*) AS total FROM assets WHERE workspace_id IS NULL AND deleted_at IS NULL AND id NOT LIKE 'demo-%' AND id NOT LIKE 'seed-%'"
  );
  return row?.total ?? 0;
}

/** Joining shares records with other people, so say so first when this phone already holds items. */
function confirmShare(count: number, crew: boolean): Promise<boolean> {
  const group = crew ? 'crew' : 'household';
  return new Promise((resolve) => {
    Alert.alert(
      `Join this ${group}?`,
      `The ${count === 1 ? '1 item' : `${count} items`} on this phone, with their photos and receipts, will be added to the ${group}'s shared records. Everyone in it can see them, and anything you add from now on is shared too.`,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Join', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

/** A signed-in account confirms an invite code. Linking happens only when the server can redeem it. */
export default function JoinHouseholdScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const params = useLocalSearchParams<{ code?: string; role?: string }>();
  const role: InviteRole = first(params.role) === 'technician' ? 'technician' : 'partner';
  const routeCode = inviteCode(first(params.code));
  const [code, setCode] = useState(routeCode);
  const [appliedRouteCode, setAppliedRouteCode] = useState(routeCode);
  const [redemption, setRedemption] = useState<InviteRedemption | 'checking'>('checking');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  // A new invite link should fill the field. Typing stays put when the route code has not changed.
  if (routeCode && routeCode !== appliedRouteCode) {
    setAppliedRouteCode(routeCode);
    setCode(routeCode);
  }

  useEffect(() => {
    let active = true;
    void inviteRedemptionStatus().then((next) => {
      if (active) setRedemption(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const crew = role === 'technician';
  const signedIn = status === 'signedIn' && Boolean(user);
  const inactive = redemption === 'inactive' || redemption === 'unconfigured';
  const lede =
    redemption === 'checking'
      ? 'Checking that invites are available…'
      : inactive
        ? 'Joining a household is not available yet, so nothing can be linked from this screen for now.'
        : !signedIn
          ? 'Sign in first, then enter the 12-digit code from your invite.'
          : crew
            ? 'Enter the 12-digit code from the crew invite. This account joins that crew if a seat is free.'
            : 'Enter the 12-digit code from the household invite. This account joins that household if a seat is free.';
  const redeem = async () => {
    if (!user || inactive) return;
    const unsynced = await unsyncedItemCount(db).catch(() => 0);
    if (unsynced > 0 && !(await confirmShare(unsynced, crew))) return;
    setBusy(true);
    setNote('');
    try {
      const deviceName = savedDeviceName(Device.deviceName || Device.modelName);
      const displayName = user.name?.trim() || user.email?.split('@')[0] || '';
      const joined = await redeemInvite(code, deviceName, displayName);
      await linkJoinedHousehold(db, user.id, joined.workspaceId);
      await refreshHouseholdEntitlement(user.id);
      const name = joined.workspaceName || (crew ? 'that crew' : 'that household');
      Alert.alert(
        joined.alreadyMember ? 'Already linked' : crew ? 'Crew linked' : 'Household linked',
        joined.alreadyMember
          ? `This account is already part of ${name}. This phone will use that ledger.`
          : `This account joined ${name}. ${joined.seatsUsed} of ${joined.maxLinked} accounts are linked.`,
      );
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (error) {
      const message = errorMessage(error);
      if (redemptionIsInactive(message)) {
        setRedemption('inactive');
        setNote('');
        return;
      }
      setNote(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          <Text style={[styles.lede, { color: colors.textSecondary }]}>{lede}</Text>
          <FormField
            label="Invite code"
            value={code}
            onChangeText={(value) => setCode(inviteCodeDraft(value))}
            keyboardType="number-pad"
            maxLength={INVITE_CODE_LENGTH}
            placeholder="000000000000"
          />
          {note ? <Text style={[styles.note, { color: colors.danger }]}>{note}</Text> : null}
          {inactive ? null : signedIn ? (
            <PrimaryButton
              label={crew ? 'Link this account to the crew' : 'Link this account'}
              onPress={() => void redeem()}
              disabled={!inviteCode(code) || redemption === 'checking'}
              loading={busy || redemption === 'checking'}
            />
          ) : (
            <PrimaryButton label="Sign in" onPress={() => router.push('/account')} disabled={redemption === 'checking'} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  lede: { fontSize: 15, lineHeight: 21 },
  note: { fontSize: 14, lineHeight: 20 },
});