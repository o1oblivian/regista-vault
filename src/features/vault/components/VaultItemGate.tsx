import { Stack, router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { ThemedView } from '@/components/ThemedView';
import { Spacing } from '@/core/theme';
import { useVaultEditingId, useVaultItemId, useVaultLocked } from '@/db/hooks';
import type { VaultSubject } from '@/db/repositories/vaultAccess';

import { useVaultGate } from '../useVaultGate';
import { VaultLockOverlay } from './VaultLockOverlay';

interface VaultItemGateProps {
  /** What `id` names. A document or service is judged by the item it belongs to. */
  subject: VaultSubject;
  id: string;
  /** The screen changes the item, so an unlocked Vault is not enough: it must have been opened from the Luxury tab. */
  edit?: boolean;
  /** The screen itself. It is not mounted until it may be seen, and is taken down again when the Vault locks. */
  children: ReactNode;
  hint?: string;
  onClose?: () => void;
}

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Stands in front of any screen that can be opened straight to one item: a link, a notification, a list left open.
 * A Vault item asks for the unlock and shows nothing about itself until then. Everything else passes through.
 */
export function VaultItemGate({ subject, id, edit = false, children, hint, onClose = leave }: VaultItemGateProps) {
  const locked = useVaultLocked();
  const gate = useVaultGate('luxury');
  const editingId = useVaultEditingId();
  const { data: item, error } = useVaultItemId(subject, id);
  const inVault = typeof item === 'string';

  if (item === null || (!locked && (!edit || (inVault && item === editingId)))) return <>{children}</>;

  return (
    <ThemedView style={styles.screen}>
      {/* The screen underneath may have left its own buttons in the bar. */}
      <Stack.Screen options={{ headerRight: () => null }} />
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        {inVault && !locked ? (
          <StudioEmptyState title="View only here" hint="Items in the Luxury Vault are changed from inside it. Open this one from the Luxury tab." />
        ) : inVault ? (
          <VaultLockOverlay
            isAuthenticating={gate.isAuthenticating}
            isGranted={gate.isGranted}
            message={gate.message}
            onUnlock={() => void gate.unlock()}
            lockedTitle="This is in the Luxury Vault"
            lockedHint={hint ?? 'Unlock the Luxury Vault to see it.'}
            unlockedHint="Opening it now."
          />
        ) : error ? (
          <StudioEmptyState title="Could not open this" hint={error.message} />
        ) : (
          <ActivityIndicator style={styles.screen} />
        )}
        {inVault || error ? <PrimaryButton label="Close" variant="secondary" onPress={onClose} style={styles.close} /> : null}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  close: { marginHorizontal: Spacing.five, marginBottom: Spacing.four },
});
