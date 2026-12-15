import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { ACCOUNTS_AVAILABLE } from '@/services/auth/authService';

import { useVaultBackup } from './useVaultBackup';
import { useVaultStatus } from './useVaultStatus';
import { VAULT_ICONS, VAULT_TONE_KEY } from './vaultTone';

/**
 * The card at the top of Settings that answers "is my stuff safe?": where the vault is kept, when it last synced
 * and was backed up, and the two things to do about it. One tap saves a backup (or opens a free account when
 * signed out); the other shares a spreadsheet copy.
 */
export function VaultStatusCard({ onExport, exporting }: { onExport: () => void; exporting: boolean }) {
  const colors = useTheme();
  const vault = useVaultStatus();
  const backup = useVaultBackup(vault.userId);

  if (vault.loading) return null;

  const tone = colors.tones[VAULT_TONE_KEY[vault.tone]];

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`Vault backup and sync. ${vault.headline}. ${vault.syncLine} ${vault.backupLine}`}
      style={[styles.card, { borderColor: tone.border, backgroundColor: colors.backgroundElement }]}>
      <Text style={[styles.kicker, { color: colors.textMuted }]}>Vault backup & sync</Text>
      <View style={styles.headRow}>
        <SymbolView name={VAULT_ICONS[vault.tone]} tintColor={tone.foreground} size={26} />
        <Text style={[styles.headline, { color: colors.text }]}>{vault.headline}</Text>
      </View>

      <View style={styles.lines}>
        <Text style={[styles.line, { color: colors.textSecondary }]}>{vault.syncLine}</Text>
        <Text style={[styles.line, { color: colors.textSecondary }]}>{vault.backupLine}</Text>
      </View>

      <View style={styles.actions}>
        {vault.signedIn ? (
          <PrimaryButton label="Back up now" onPress={() => void backup.backUp()} loading={backup.busy} />
        ) : ACCOUNTS_AVAILABLE ? (
          <PrimaryButton label="Create free account" onPress={() => router.push('/account')} />
        ) : null}
        <PrimaryButton label="Export a copy" variant="secondary" onPress={onExport} loading={exporting} />
      </View>

      {vault.signedIn ? null : (
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          A free account backs up and syncs your records automatically. An exported copy is a spreadsheet you keep.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: Spacing.three, gap: Spacing.three },
  kicker: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  headline: { flex: 1, fontFamily: SERIF_FONT, fontSize: 22, lineHeight: 28 },
  lines: { gap: 4 },
  line: { fontSize: 14, lineHeight: 20 },
  actions: { gap: Spacing.two },
  hint: { fontSize: 12, lineHeight: 17 },
});
