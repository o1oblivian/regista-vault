import * as Device from 'expo-device';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { ThemedView } from '@/components/themed-view';
import { Spacing, useTheme } from '@/core/theme';
import { FormField } from '@/features/assets/form/components/FormField';
import { useAuth } from '@/features/auth/AuthContext';
import { inviteCode, redemptionIsInactive, type InviteRole } from '@/features/household/inviteMessage';
import { inviteRedemptionStatus, linkJoinedHousehold, redeemInvite, type InviteRedemption } from '@/services/householdInviteService';

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

/** A signed-in account confirms an invite code. Linking happens only when the server can redeem it. */
export default function JoinHouseholdScreen() {
  const colors = useTheme();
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
  const inactive = redemption === 'inactive' || redemption === 'unconfigured';
  const lede =
    redemption === 'checking'
      ? 'Checking whether this invite can be redeemed.'
      : inactive
        ? 'This code is ready to confirm. Joining another account is not available yet, because invite lookup is not switched on for the server. Nothing is linked from this screen.'
        : crew
          ? 'Confirm the code from the crew invite. Signing in and linking adds this account to that ledger when a seat is free.'
          : 'Confirm the code from the household invite. Signing in and linking adds this account to that ledger when a seat is free.';

  const redeem = async () => {
    if (!user || inactive) return;
    setBusy(true);
    setNote('');
    try {
      const deviceName = Device.deviceName || Device.modelName || 'This device';
      const displayName = user.name?.trim() || user.email?.split('@')[0] || '';
      const joined = await redeemInvite(code, deviceName, displayName);
      await linkJoinedHousehold(db, user.id, joined.workspaceId);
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
      const message = error instanceof Error ? error.message : String(error);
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.lede, { color: colors.textSecondary }]}>{lede}</Text>
        <FormField
          label="Invite code"
          value={code}
          onChangeText={(value) => setCode(inviteCode(value) || value.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="000000"
        />
        {note ? <Text style={[styles.note, { color: colors.danger }]}>{note}</Text> : null}
        {inactive ? null : status === 'signedIn' && user ? (
          <PrimaryButton
            label={crew ? 'Link this account to the crew' : 'Link this account'}
            onPress={() => void redeem()}
            disabled={code.length !== 6 || redemption === 'checking'}
            loading={busy || redemption === 'checking'}
          />
        ) : (
          <PrimaryButton label="Sign in" onPress={() => router.push('/account')} disabled={redemption === 'checking'} />
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  lede: { fontSize: 15, lineHeight: 21 },
  note: { fontSize: 14, lineHeight: 20 },
});