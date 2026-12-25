import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { useAsset, useMaintenanceItem, useActiveCurrency } from '@/db/hooks';
import { completeMaintenance } from '@/db/repositories/maintenance';
import { FormField } from '@/features/assets/form/components/FormField';
import { VaultItemGate } from '@/features/vault/components/VaultItemGate';
import { addDaysIso, formatShortDate, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { parseMoneyInput } from '@/lib/money';

/** Confirms a service as done today, with optional cost and notes, and schedules the next one. */
function CompleteMaintenanceScreen() {
  const currency = useActiveCurrency();
  const db = useSQLiteContext();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: item, isLoading } = useMaintenanceItem(id);
  const { data: asset } = useAsset(item?.assetId ?? '');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const costValue = cost.trim() === '' ? undefined : parseMoneyInput(cost);
  const costError = costValue === null ? 'Enter a valid amount, or leave blank.' : undefined;
  const interval = asset?.maintenanceIntervalDays;

  const confirm = async () => {
    if (costValue === null) return;
    setIsSaving(true);
    try {
      await completeMaintenance(db, id, { cost: costValue, notes });
      router.back();
    } catch (error) {
      Alert.alert('Could not complete service', errorMessage(error));
      setIsSaving(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{ title: 'Complete service', headerLeft: () => <HeaderTextButton label="Cancel" onPress={router.back} /> }}
      />
      {isLoading ? (
        <ActivityIndicator style={styles.screen} />
      ) : !item || item.completedDate ? (
        <ThemedText themeColor="textSecondary" style={styles.message}>
          This service is no longer pending.
        </ThemedText>
      ) : (
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + insets.bottom }]}
            keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle">{item.assetName}</ThemedText>
            <ThemedText themeColor="textSecondary">
              {item.title}, due {formatShortDate(item.dueDate)}
            </ThemedText>
            <FormField label={`Cost in ${currency} (optional)`} value={cost} onChangeText={setCost} error={costError} keyboardType="decimal-pad" placeholder="120" />
            <FormField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Parts replaced, who did the work" />
            <Text style={[styles.next, { color: colors.textSecondary }]}>
              {interval
                ? `Next service will be scheduled for ${formatShortDate(addDaysIso(todayIso(), interval))}.`
                : 'No interval is set, so no further service will be scheduled.'}
            </Text>
            <PrimaryButton label="Mark as done" onPress={confirm} loading={isSaving} disabled={costValue === null} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  message: { padding: Spacing.four, textAlign: 'center' },
  next: { fontSize: 13, lineHeight: 18 },
});

/** A Vault item asks for the unlock before any of the screen is built. */
export default function GatedCompleteMaintenanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VaultItemGate edit subject="service" id={id}>
      <CompleteMaintenanceScreen />
    </VaultItemGate>
  );
}
