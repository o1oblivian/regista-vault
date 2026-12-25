import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { InfoRow } from '@/components/InfoRow';
import { SectionCard } from '@/components/SectionCard';
import { ThemedView } from '@/components/ThemedView';
import { Radius, Spacing, Typography, useTheme, type ToneName } from '@/core/theme';
import { useVaultItemId, useIssuedDossier, useVaultLocked } from '@/db/hooks';

type VerificationState = 'confirmed' | 'mismatch' | 'unknown' | 'malformed';

const HASH_PATTERN = /^[0-9A-F]{64}$/;

const COPY: Record<VerificationState, { tone: ToneName; title: string; body: string; symbol: SymbolViewProps['name'] }> = {
  confirmed: {
    tone: 'success',
    title: 'Record confirmed',
    body: 'This dossier was issued by this Regista registry, and its hash matches the record exactly.',
    symbol: { ios: 'checkmark.seal.fill', android: 'verified' },
  },
  mismatch: {
    tone: 'danger',
    title: 'Hash does not match',
    body: 'A dossier with this reference was issued here, but the hash on the code is different. The document may have been altered.',
    symbol: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  },
  unknown: {
    tone: 'warning',
    title: 'No record on this device',
    body: 'This device has no record of issuing this dossier. Confirm it on the device that created it, which keeps the only record.',
    symbol: { ios: 'questionmark.circle.fill', android: 'help' },
  },
  malformed: {
    tone: 'warning',
    title: 'Unreadable code',
    body: 'The verification code is incomplete, so it cannot be checked.',
    symbol: { ios: 'qrcode', android: 'qr_code' },
  },
};

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** Opened by the QR code printed on an Insurance Dossier (`regista://verify?d=...&h=...`). */
export default function VerifyDossierScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { d, h } = useLocalSearchParams<{ d?: string; h?: string }>();
  const id = d ?? '';
  const hash = (h ?? '').toUpperCase();
  const isWellFormed = id !== '' && HASH_PATTERN.test(hash);
  const { data: issued, isLoading } = useIssuedDossier(id);
  const vaultLocked = useVaultLocked();
  const { data: vaultItem } = useVaultItemId('asset', issued?.assetId ?? '');
  const nameHidden = vaultLocked && vaultItem !== null;

  const state: VerificationState = !isWellFormed
    ? 'malformed'
    : !issued
      ? 'unknown'
      : issued.verificationHash === hash
        ? 'confirmed'
        : 'mismatch';
  const copy = COPY[state];
  const tone = colors.tones[copy.tone];

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: 'Verify dossier', headerLeft: () => <HeaderTextButton label="Close" onPress={close} /> }} />
      {isLoading && isWellFormed ? (
        <ActivityIndicator style={styles.screen} color={colors.accent} />
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Spacing.six + insets.bottom }]}>
          <View style={[styles.verdict, { backgroundColor: tone.background, borderColor: tone.border }]}>
            <SymbolView name={copy.symbol} tintColor={tone.foreground} size={34} />
            <Text style={[styles.title, { color: colors.text }]}>{copy.title}</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{copy.body}</Text>
          </View>

          {isWellFormed ? (
            <SectionCard title="Dossier">
              <InfoRow label="Reference" value={id} />
              {issued ? (
                <>
                  <InfoRow label="Item" value={nameHidden ? 'Vault item (locked)' : issued.assetName} />
                  <InfoRow
                    label="Issued"
                    value={new Date(issued.issuedAt).toLocaleString('en-AU', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  />
                </>
              ) : null}
              <Text style={[styles.hashLabel, { color: colors.textSecondary }]}>HASH ON THE CODE (SHA-256)</Text>
              <Text style={[styles.hash, { color: colors.text }]} selectable>
                {hash}
              </Text>
            </SectionCard>
          ) : null}

          <Text style={[styles.note, { color: colors.textSecondary }]}>
            Regista keeps this record on the device that issued the dossier. A match confirms the document is the one
            generated here; it is not an independent audit or valuation.
          </Text>
        </ScrollView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six },
  verdict: {
    alignItems: 'center',
    gap: Spacing.two + 2,
    padding: Spacing.four,
    borderRadius: Radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: { ...Typography.display, fontSize: 30, lineHeight: 34, textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  hashLabel: { ...Typography.micro, marginTop: Spacing.two },
  hash: { ...Typography.mono, fontSize: 12, lineHeight: 18, letterSpacing: 0.4 },
  note: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
