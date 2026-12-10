import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { RedRule } from '@/components/RedRule';
import { ENV } from '@/config/env';
import { DISPLAY_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { inviteShareMessage, redemptionIsInactive, seatsOpen, type InviteRole } from '@/features/household/inviteMessage';
import { publishInvite, type StoredInvite } from '@/services/householdInviteService';
import { runSync } from '@/services/syncService';
import { activeWorkspaceId } from '@/services/workspaceService';

export type InviteKind = InviteRole;

/** A fresh 6-digit code, 100000 to 999999, from the device's random source. */
export function newInviteCode(): string {
  const [a = 0, b = 0, c = 0, d = 0] = Crypto.getRandomBytes(4);
  const value = ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
  return String(100_000 + (value % 900_000));
}

const COPY: Record<InviteKind, { title: string; lede: string; button: string }> = {
  partner: {
    title: 'Invite partner',
    lede: 'Share this code and the app link. Your partner signs in on their phone and enters the code to join your household ledger.',
    button: 'Share invite code',
  },
  technician: {
    title: 'Add technician',
    lede: 'Share this code and the app link. A technician signs in and enters the code to join your crew ledger.',
    button: 'Share invite link',
  },
};

/** The invite sheet: stores a code for this household, then hands the code and the app links to the share sheet. */
export function InviteModal({ kind, onClose }: { kind: InviteKind | null; onClose: () => void }) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const [stored, setStored] = useState<StoredInvite | null>(null);
  const [localCode, setLocalCode] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const copy = kind ? COPY[kind] : COPY.partner;
  const signedIn = status === 'signedIn' && user !== null;
  const openSeats = stored ? seatsOpen(stored.maxLinked, stored.seatsUsed) : 0;
  const sessionKey = `${kind ?? ''}:${signedIn && user ? user.id : 'signed-out'}`;
  const [appliedKey, setAppliedKey] = useState(sessionKey);

  // Opening, closing, or switching who is signed in resets the sheet before any network work.
  if (sessionKey !== appliedKey) {
    setAppliedKey(sessionKey);
    setStored(null);
    if (!kind) {
      setLocalCode('');
      setNote('');
      setBusy(false);
    } else if (!signedIn || !user) {
      setLocalCode(newInviteCode());
      setNote('Sign in to store this code. Until invite redemption is switched on, another account cannot join.');
      setBusy(false);
    } else {
      setLocalCode('');
      setNote('Saving this code to your household…');
      setBusy(true);
    }
  }

  useEffect(() => {
    if (!kind || !signedIn || !user) return;
    let active = true;
    void runSync(db, user)
      .catch(() => undefined)
      .then(async () => {
        const workspaceId = await activeWorkspaceId(db);
        if (!workspaceId) {
          throw new Error('Open Regista while signed in once so your household exists, then share the code.');
        }
        return publishInvite(kind, newInviteCode, workspaceId);
      })
      .then((invite) => {
        if (!active) return;
        setStored(invite);
        const left = seatsOpen(invite.maxLinked, invite.seatsUsed);
        setNote(
          left > 0
            ? `${invite.seatsUsed} of ${invite.maxLinked} accounts linked. ${left === 1 ? 'One more account' : `${left} more accounts`} can still join with this code.`
            : `${invite.seatsUsed} of ${invite.maxLinked} accounts linked.`
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStored(null);
        const message = error instanceof Error ? error.message : String(error);
        if (redemptionIsInactive(message)) {
          setLocalCode(newInviteCode());
          setNote('This code is held on this device. Invite redemption is not switched on for the server yet, so another account cannot join.');
          return;
        }
        setLocalCode('');
        setNote(message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [db, kind, signedIn, user]);

  const shown = stored?.code || localCode;
  const canShare = Boolean(kind && shown) && (stored ? openSeats > 0 : localCode !== '');

  const share = async () => {
    if (!kind || !shown || !canShare) return;
    try {
      await Share.share({
        message: inviteShareMessage(shown, kind, { origin: ENV.inviteOrigin, appleId: ENV.appStoreId }),
      });
    } catch (error) {
      Alert.alert('Could not share the invite', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Modal visible={kind !== null} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable accessibilityLabel="Close invite" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.backgroundSheet, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
          <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
            {copy.title}
          </Text>
          <RedRule />
          <Text style={[styles.lede, { color: colors.textSecondary }]}>{copy.lede}</Text>
          {shown ? (
            <Text selectable style={[styles.code, Typography.tabular, { color: colors.text, borderColor: colors.border }]}>
              {shown}
            </Text>
          ) : null}
          {note ? <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text> : null}
          {signedIn ? (
            <PrimaryButton label={copy.button} onPress={() => void share()} disabled={!canShare} loading={busy} />
          ) : (
            <PrimaryButton
              label="Sign in"
              onPress={() => {
                onClose();
                router.push('/account');
              }}
            />
          )}
          <PrimaryButton label="Done" variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: Spacing.three, gap: Spacing.three },
  heading: { fontFamily: DISPLAY_FONT, fontSize: 16, letterSpacing: 2, textTransform: 'uppercase' },
  lede: { fontSize: 14, lineHeight: 20 },
  code: { fontSize: 44, letterSpacing: 10, textAlign: 'center', paddingVertical: Spacing.three, borderWidth: StyleSheet.hairlineWidth },
  note: { fontSize: 12, lineHeight: 17 },
});
