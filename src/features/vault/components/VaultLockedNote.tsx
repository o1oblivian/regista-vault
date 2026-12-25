import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/core/theme';
import { useVaultLocked } from '@/db/hooks';

/** Says that a total or an export may be short. It shows whenever the Vault is locked, so it never says what is in it. */
export function VaultLockedNote() {
  const colors = useTheme();
  const locked = useVaultLocked();
  if (!locked) return null;
  return (
    <Text style={[styles.note, { color: colors.textSecondary }]}>
      The Luxury Vault is locked, so anything in it is left out here. Unlock it from the Luxury tab to include it.
    </Text>
  );
}

const styles = StyleSheet.create({ note: { fontSize: 13, lineHeight: 19 } });
