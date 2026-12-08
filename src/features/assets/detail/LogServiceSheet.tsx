import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/primary-button';
import { Spacing, useTheme } from '@/core/theme';
import { SERVICE_KINDS, logServiceEntry, type ServiceKind } from '@/db/repositories/maintenance';
import { daysForDueDate, dueDateForDays } from '@/features/assets/detail/dueEntry';
import { DateField } from '@/features/assets/form/components/DateField';
import { FormField } from '@/features/assets/form/components/FormField';
import { todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { parseMoneyInput } from '@/lib/money';
import type { Asset } from '@/types/asset';

/** Days offered as one-tap choices for "next due", chosen for how trades and studios actually schedule checks. */
const NEXT_DUE_CHOICES = [
  { label: '3 months', days: 91 },
  { label: '6 months', days: 182 },
  { label: '1 year', days: 365 },
] as const;

function wholeDays(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= 0 && value <= 3650 ? value : Number.NaN;
}

/**
 * Log work that has been done in a few taps: what it was (service, calibration, inspection, repair), an optional
 * cost and note, and when it is next due. It writes a dated record to the item's history and books the next one.
 */
export function LogServiceSheet({ asset, visible, onClose }: { asset: Asset; visible: boolean; onClose: () => void }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const [today] = useState(todayIso);
  const [kind, setKind] = useState<ServiceKind>('Service');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [days, setDays] = useState(asset.maintenanceIntervalDays ? String(asset.maintenanceIntervalDays) : '');
  const [due, setDue] = useState(() => {
    const starting = asset.maintenanceIntervalDays;
    return starting && starting > 0 ? dueDateForDays(todayIso(), starting) : '';
  });
  const [saving, setSaving] = useState(false);

  const parsedDays = wholeDays(days);
  const parsedCost = cost.trim() === '' ? undefined : (parseMoneyInput(cost) ?? Number.NaN);
  const daysError = Number.isNaN(parsedDays) ? 'Enter a whole number of days' : undefined;
  const dueError = due !== '' && daysForDueDate(today, due) === null ? 'Pick today or a later date' : undefined;
  const costError = parsedCost !== undefined && Number.isNaN(parsedCost) ? 'Enter an amount' : undefined;

  const applyDays = (text: string) => {
    setDays(text);
    const next = wholeDays(text);
    setDue(next === null || Number.isNaN(next) ? '' : dueDateForDays(today, next));
  };

  const applyDue = (iso: string) => {
    setDue(iso);
    if (iso === '') {
      setDays('');
      return;
    }
    const next = daysForDueDate(today, iso);
    setDays(next === null ? '' : String(next));
  };

  const save = async () => {
    if (saving || daysError || dueError || costError) return;
    setSaving(true);
    try {
      await logServiceEntry(db, asset.id, {
        title: kind,
        cost: parsedCost,
        notes,
        nextDueInDays: parsedDays ?? undefined,
      });
      haptics.success();
      setCost('');
      setNotes('');
      onClose();
    } catch (error) {
      Alert.alert('Could not log it', error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet visible={visible} title="Log work" onClose={onClose}>
      <View style={styles.chips}>
        {SERVICE_KINDS.map((option) => {
          const selected = option === kind;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setKind(option)}
              style={[styles.chip, { borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.backgroundSelected : 'transparent' }]}>
              <Text style={[styles.chipText, { color: selected ? colors.text : colors.textSecondary }]}>{option}</Text>
            </Pressable>
          );
        })}
      </View>
      <FormField label={`Cost (${asset.currency}, optional)`} value={cost} onChangeText={setCost} error={costError} keyboardType="decimal-pad" />
      <FormField label="Note (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Certificate number, what was replaced, who did it" />
      <FormField label="Next due in (days, optional)" value={days} onChangeText={applyDays} error={daysError} keyboardType="number-pad" />
      <DateField label="Next due" value={due} onChange={applyDue} error={dueError} clearable />
      <View style={styles.chips}>
        {NEXT_DUE_CHOICES.map((choice) => {
          const selected = days === String(choice.days);
          return (
            <Pressable
              key={choice.days}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => applyDays(String(choice.days))}
              hitSlop={6}>
              <Text style={[styles.quick, { color: selected ? colors.text : colors.accent }]}>{choice.label.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </View>
      <PrimaryButton
        label={`Log ${kind.toLowerCase()}`}
        onPress={() => void save()}
        loading={saving}
        disabled={Boolean(daysError || dueError || costError)}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignItems: 'center' },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 14, fontWeight: '500' },
  quick: { fontSize: 12, fontWeight: '700', letterSpacing: 1.4, paddingRight: Spacing.three },
});
