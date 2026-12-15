import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { useTheme } from '@/core/theme';

import { useVaultStatus } from './useVaultStatus';
import { VAULT_ICONS, VAULT_TONE_KEY } from './vaultTone';

/**
 * A small mark on the Home header saying whether the vault is safe: a cloud with a tick when backed up, spinning
 * arrows while syncing, a warning cloud when sync needs attention, a phone when the records are only on this one.
 * Tapping it opens Settings, where the full card is.
 */
export function VaultStatusBadge() {
  const colors = useTheme();
  const ripple = useRipple(true);
  const vault = useVaultStatus();

  if (vault.loading) return null;

  const tone = colors.tones[VAULT_TONE_KEY[vault.tone]];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Vault: ${vault.badge}`}
      accessibilityHint="Opens Settings, where backup and sync are managed"
      android_ripple={ripple}
      hitSlop={12}
      onPress={() => router.navigate('/settings')}
      style={styles.badge}>
      <SymbolView name={VAULT_ICONS[vault.tone]} tintColor={tone.foreground} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { justifyContent: 'center', alignItems: 'center', minWidth: 28, minHeight: 28 },
});
