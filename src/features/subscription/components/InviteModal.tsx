import * as Crypto from 'expo-crypto';
import { useMemo } from 'react';
import { Alert, Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { RedRule } from '@/components/RedRule';
import { DISPLAY_FONT, Spacing, Typography, useTheme } from '@/core/theme';

export type InviteKind = 'partner' | 'technician';

/** A fresh 6-digit code, 100000 to 999999, from the device's random source. */
export function newInviteCode(): string {
  const [a = 0, b = 0, c = 0, d = 0] = Crypto.getRandomBytes(4);
  const value = ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
  return String(100_000 + (value % 900_000));
}

export function inviteLink(code: string): string {
  return `regista://join?code=${code}&role=technician`;
}

const COPY: Record<InviteKind, { title: string; lede: string; button: string }> = {
  partner: {
    title: 'Invite partner',
    lede: 'Give your partner this 6-digit code. They enter it in Regista to link their device to your household ledger.',
    button: 'Share invite code',
  },
  technician: {
    title: 'Add technician',
    lede: 'Send this invite link to a technician. It joins their device to your crew and fleet asset ledger.',
    button: 'Share invite link',
  },
};

/** The invite sheet: shows a fresh code (partner) or link (technician) and hands it to the system share sheet. */
export function InviteModal({ kind, onClose }: { kind: InviteKind | null; onClose: () => void }) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const code = useMemo(() => (kind ? newInviteCode() : ''), [kind]);
  const copy = kind ? COPY[kind] : COPY.partner;
  const shown = kind === 'technician' ? inviteLink(code) : code;

  const share = async () => {
    try {
      await Share.share({
        message:
          kind === 'technician'
            ? `Join my crew on Regista: ${inviteLink(code)} (code ${code})`
            : `Join my Regista household with this code: ${code}`,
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
          <Text
            selectable
            style={[kind === 'technician' ? styles.link : styles.code, Typography.tabular, { color: colors.text, borderColor: colors.border }]}>
            {shown}
          </Text>
          <Text style={[styles.note, { color: colors.textMuted }]}>
            Invites cannot be redeemed yet. Until they can, the code is only held on this device.
          </Text>
          <PrimaryButton label={copy.button} onPress={() => void share()} />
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
  link: { fontSize: 15, textAlign: 'center', padding: Spacing.three, borderWidth: StyleSheet.hairlineWidth },
  note: { fontSize: 12, lineHeight: 17 },
});
