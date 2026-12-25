import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AssetPhoto } from '@/components/AssetPhoto';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SheetModal } from '@/components/SheetModal';
import { Control, LABEL_FONT, Radius, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency, useAsset, useAssetMaintenance, useReminderOverrides, useReminderSchedule } from '@/db/hooks';
import { rescheduleMaintenance } from '@/db/repositories/maintenance';
import { updateReminderOverride } from '@/db/repositories/reminderSettings';
import {
  DEFAULT_SCHEDULE,
  describeServiceWhen,
  diffOverride,
  draftFromOverride,
  normalizeTime,
  type ReminderSchedule,
} from '@/domain/reminders/reminderSchedule';
import { placeLabel } from '@/features/assets/form/locationPlaces';
import { DateField } from '@/features/assets/form/components/DateField';
import { FormField } from '@/features/assets/form/components/FormField';
import { selectedReminderDays } from '@/features/reminders/components/DayChips';
import { ReminderScheduleEditor } from '@/features/reminders/components/ReminderScheduleEditor';
import { formatShortDate, isValidIsoDate, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { formatMoney } from '@/lib/money';
import type { MaintenanceItem, MaintenanceRecord } from '@/types/asset';

import { serviceLabel, warrantyStanding } from '../logic/serviceLabel';

const NO_HISTORY: MaintenanceRecord[] = [];

interface TaskSheetProps {
  item: MaintenanceItem;
  onClose: () => void;
  onMarkComplete: (item: MaintenanceItem) => void;
}

function historyLine(record: MaintenanceRecord, currency: string): string {
  const who = record.provider?.trim() || 'Owner';
  const cost = record.cost === undefined ? 'No charge' : formatMoney(record.cost, currency, true);
  const note = record.notes?.trim();
  return [who, cost, note].filter(Boolean).join(' · ');
}

function RescheduleForm({
  item,
  initial,
  onSave,
}: {
  item: MaintenanceItem;
  initial: ReminderSchedule;
  onSave: (dueDate: string, dueTime: string, intervalDays: number | null, reminders: ReminderSchedule) => Promise<void>;
}) {
  const [due, setDue] = useState(item.dueDate);
  const [every, setEvery] = useState(item.intervalDays ? String(item.intervalDays) : '');
  const [reminders, setReminders] = useState<ReminderSchedule>(() => ({
    ...initial,
    defaultTime: normalizeTime(item.dueTime) ?? initial.defaultTime,
    stageTimes: {},
  }));
  const [saving, setSaving] = useState(false);
  const everyDays = every.trim() === '' ? null : /^[1-9]\d{0,3}$/.test(every.trim()) ? Number(every.trim()) : 'bad';
  const everyError =
    everyDays === 'bad' || (typeof everyDays === 'number' && everyDays > 3650)
      ? 'Enter a number of days between 1 and 3650, or leave blank.'
      : undefined;

  const save = async () => {
    if (!isValidIsoDate(due) || everyDays === 'bad' || (typeof everyDays === 'number' && everyDays > 3650)) return;
    setSaving(true);
    try {
      await onSave(due, reminders.defaultTime, everyDays, {
        ...reminders,
        offsets: selectedReminderDays(reminders.offsets),
        stageTimes: {},
      });
    } catch (error) {
      Alert.alert('Could not reschedule', errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <View style={styles.reschedule}>
      <ReminderScheduleEditor
        draft={reminders}
        onChange={setReminders}
        middle={
          <>
            <DateField label="Due" value={due} onChange={setDue} />
            <FormField label="Every (days)" value={every} onChangeText={setEvery} keyboardType="number-pad" placeholder="180" error={everyError} />
          </>
        }
      />
      <PrimaryButton label="Save" onPress={() => void save()} loading={saving} disabled={!isValidIsoDate(due) || Boolean(everyError)} />
    </View>
  );
}

/** The task, not the whole item: where it is, the warranty, the history, and a way through to the full record. */
export function TaskSheet({ item, onClose, onMarkComplete }: TaskSheetProps) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const currency = useActiveCurrency();
  const { data: asset } = useAsset(item.assetId);
  const { data: history } = useAssetMaintenance(item.assetId);
  const { data: global } = useReminderSchedule();
  const { data: overrides } = useReminderOverrides();
  const pending = !item.completedDate;
  const title = serviceLabel(item.title);
  const [rescheduling, setRescheduling] = useState(false);

  const base = global ?? DEFAULT_SCHEDULE;
  const stored = useMemo(
    () => (overrides ? draftFromOverride(base, overrides[item.id]) : undefined),
    [overrides, base, item.id]
  );

  const place = asset ? placeLabel(asset.location, asset.recordClass === 'work') : placeLabel(item.assetLocation, item.assetRecordClass === 'work');
  const identity = [place, asset?.modelNumber, asset?.serialNumber].filter((part) => part && part.trim() !== '').join(' · ');
  const badge = warrantyStanding(asset?.warrantyEndDate, todayIso());
  const visits = (history ?? NO_HISTORY).filter((record) => record.completedDate);

  return (
    <SheetModal visible onClose={onClose} closeLabel={`Close ${title}`} bottomPadding={insets.bottom + 16} header={
      <View style={styles.asset}>
        <AssetPhoto uri={item.assetPhotoUrl} style={styles.photo} />
        <View style={styles.identity}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{item.assetName}</Text>
          {identity ? (
            <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={2}>{identity}</Text>
          ) : null}
        </View>
        <Text style={[styles.badge, { color: colors.text, borderColor: colors.border }]}>{badge}</Text>
      </View>
    }>
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        <Text style={[styles.task, { color: colors.text }]}>
          {pending
            ? `${title} · Due ${describeServiceWhen(item.dueDate, item.dueTime)}`
            : `${title} · Done ${formatShortDate(item.completedDate ?? item.dueDate)}`}
        </Text>
        {pending && !item.isVaultItem ? (
          <View style={styles.actions}>
            <PrimaryButton label="Mark complete" onPress={() => onMarkComplete(item)} style={styles.action} />
            <PrimaryButton label="Reschedule" variant="secondary" onPress={() => setRescheduling((open) => !open)} style={styles.action} />
          </View>
        ) : null}
        {pending && !item.isVaultItem && rescheduling && stored ? (
          <RescheduleForm
            item={item}
            initial={stored}
            onSave={async (dueDate, dueTime, intervalDays, reminders) => {
              await rescheduleMaintenance(db, item.id, { title: item.title, dueDate, dueTime, intervalDays });
              await updateReminderOverride(db, item.id, (current) => diffOverride(base, reminders, current));
              setRescheduling(false);
            }}
          />
        ) : null}
        <Text style={[styles.section, { color: colors.textSecondary }]}>Service history</Text>
        {visits.length === 0 ? (
          <Text style={[styles.meta, { color: colors.textMuted }]}>Nothing has been logged for this item yet.</Text>
        ) : (
          visits.map((record) => (
            <View key={record.id} style={[styles.visit, { borderBottomColor: colors.border }]}>
              <Text style={[styles.visitTitle, { color: colors.text }]}>
                {formatShortDate(record.completedDate ?? record.dueDate)} · {serviceLabel(record.title)}
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{historyLine(record, currency)}</Text>
              {record.receiptUrl ? <AssetPhoto uri={record.receiptUrl} style={styles.receipt} accessibilityLabel="Service receipt" /> : null}
            </View>
          ))
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            router.push({ pathname: '/asset/[id]', params: { id: item.assetId } });
          }}
          style={styles.link}>
          <Text style={[styles.linkLabel, { color: colors.textSecondary }]}>View full asset record</Text>
        </Pressable>
      </ScrollView>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  asset: { flexDirection: 'row', alignItems: 'center', gap: Control.gap },
  photo: { width: Control.chip, height: Control.chip, borderRadius: Radius.chip },
  identity: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13, lineHeight: 18 },
  badge: {
    flexShrink: 1,
    maxWidth: 120,
    borderWidth: 1,
    paddingHorizontal: Control.gap,
    paddingVertical: Spacing.one,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  scroll: { flexShrink: 1 },
  body: { gap: Spacing.two },
  task: { fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', gap: Control.gap },
  action: { flex: 1 },
  reschedule: { gap: Spacing.two },
  section: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', marginTop: Spacing.two },
  visit: { gap: 2, paddingBottom: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth },
  visitTitle: { fontSize: 15 },
  receipt: { width: Control.height, height: Control.height, marginTop: Spacing.one, borderRadius: Radius.chip },
  link: { minHeight: Control.height, justifyContent: 'center' },
  linkLabel: { fontSize: 15, textDecorationLine: 'underline' },
});
