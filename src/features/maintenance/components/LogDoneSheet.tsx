import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { completeMaintenance } from '@/db/repositories/maintenance';
import { FormField } from '@/features/assets/form/components/FormField';
import { DateField } from '@/features/assets/form/components/DateField';
import { acquireImage } from '@/features/media/acquireImage';
import { addDaysIso, formatShortDate, isValidIsoDate, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { parseMoneyInput } from '@/lib/money';
import type { MaintenanceItem } from '@/types/asset';

import { serviceLabel } from '../logic/serviceLabel';

interface LogDoneSheetProps {
  item: MaintenanceItem;
  onClose: () => void;
}

/** The same log from Done on a row and from Mark complete: the day, notes, who did it, the cost, and a receipt. */
export function LogDoneSheet({ item, onClose }: LogDoneSheetProps) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const currency = useActiveCurrency();
  const title = serviceLabel(item.title);
  const [doneOn, setDoneOn] = useState(todayIso);
  const [notes, setNotes] = useState('');
  const [provider, setProvider] = useState('');
  const [cost, setCost] = useState('');
  const [receiptUri, setReceiptUri] = useState('');
  const [saving, setSaving] = useState(false);

  const parsed = cost.trim() === '' ? undefined : parseMoneyInput(cost);
  const costError = parsed === null ? 'Enter a valid amount, or leave blank.' : undefined;
  const dateError = !isValidIsoDate(doneOn) || doneOn > todayIso() ? 'Pick today or an earlier day.' : undefined;
  const next = item.intervalDays ? formatShortDate(addDaysIso(doneOn, item.intervalDays)) : '';

  const attach = async () => {
    const image = await acquireImage('Attach receipt or photo');
    if (image) setReceiptUri(image.uri);
  };

  const save = async () => {
    if (parsed === null || dateError) return;
    setSaving(true);
    try {
      await completeMaintenance(db, item.id, {
        completedDate: doneOn,
        notes,
        provider,
        cost: parsed,
        receiptUri: receiptUri || undefined,
      });
      onClose();
    } catch (error) {
      Alert.alert('Could not complete service', errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <BottomSheet visible title="Mark complete" onClose={onClose} bottomPadding={insets.bottom + 16}>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {item.assetName} · {title}
      </Text>
      <DateField label="Completed" value={doneOn} onChange={setDoneOn} error={dateError} />
      <FormField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Parts replaced, what was found" />
      <FormField label="Service provider" value={provider} onChangeText={setProvider} placeholder="Workshop or technician" />
      <FormField
        label={`Service cost (${currency})`}
        value={cost}
        onChangeText={setCost}
        error={costError}
        keyboardType="decimal-pad"
        placeholder="0.00"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={receiptUri ? 'Replace receipt or photo' : 'Attach receipt or photo'}
        onPress={() => void attach()}
        style={[styles.attach, { borderColor: colors.border }]}>
        <Text style={[styles.attachLabel, { color: colors.text }]}>{receiptUri ? 'Receipt attached' : 'Attach receipt or photo'}</Text>
      </Pressable>
      {receiptUri ? (
        <Pressable accessibilityRole="button" onPress={() => setReceiptUri('')} style={styles.remove}>
          <Text style={[styles.removeLabel, { color: colors.textSecondary }]}>Remove receipt</Text>
        </Pressable>
      ) : null}
      <Text style={[styles.next, { color: colors.textSecondary }]}>
        {next
          ? `Next ${title.toLowerCase()} will be due ${next}.`
          : `No further ${title.toLowerCase()} will be scheduled.`}
      </Text>
      <View style={styles.save}>
        <PrimaryButton label="Save" onPress={() => void save()} loading={saving} disabled={parsed === null || Boolean(dateError)} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  meta: { fontSize: 14, lineHeight: 20 },
  attach: {
    height: Control.chip,
    paddingHorizontal: Control.pad,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachLabel: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  remove: { height: Control.chip, justifyContent: 'center' },
  removeLabel: { fontSize: 14 },
  next: { fontSize: 13, lineHeight: 18 },
  save: { marginTop: Spacing.two },
});
