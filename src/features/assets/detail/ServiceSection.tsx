import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, useTheme } from '@/core/theme';
import { useAssetDocuments, useAssetMaintenance, useCanEditItem } from '@/db/hooks';
import { openDocument } from '@/features/vault/openDocument';
import { describeServiceWhen } from '@/domain/reminders/reminderSchedule';
import { formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { attachmentsForWork } from '@/lib/workRecord';
import type { Asset, MaintenanceRecord, VaultDocument } from '@/types/asset';

import { editItemParams } from '../form/editFocus';
import { DueChip } from '../components/DueChip';
import { LogServiceSheet } from './LogServiceSheet';
import { Section } from './Section';

const NO_RECORDS: MaintenanceRecord[] = [];
const NO_DOCUMENTS: VaultDocument[] = [];

function describeCompleted(record: MaintenanceRecord, currency: string): string {
  return record.cost === undefined ? record.title : `${record.title} · ${formatMoney(record.cost, currency, true)}`;
}

/** The next service with a one-tap completion, then any notes and history. One quiet line when nothing is planned. */
export function ServiceSection({ asset }: { asset: Asset }) {
  const colors = useTheme();
  const canEdit = useCanEditItem(asset);
  const [logging, setLogging] = useState(false);
  const { data } = useAssetMaintenance(asset.id);
  const { data: documentData } = useAssetDocuments(asset.id);
  const documents = documentData ?? NO_DOCUMENTS;
  const records = data ?? NO_RECORDS;
  const pending = records.find((record) => !record.completedDate);
  const history = records.filter((record) => record.completedDate);
  const dueDate = pending?.dueDate ?? asset.nextServiceDate;
  const dueTime = pending?.dueTime ?? asset.nextServiceTime;

  const markDone = () =>
    pending && router.push({ pathname: '/maintenance/complete/[id]', params: { id: pending.id } });
  const schedule = () => router.push({ pathname: '/asset/edit/[id]', params: editItemParams(asset.id, 'service') });
  const editNotes = () => router.push({ pathname: '/asset/edit/[id]', params: editItemParams(asset.id, 'notes') });

  return (
    <Section
      title="Service"
      action={!canEdit ? undefined : pending ? { label: 'Mark done', onPress: markDone } : { label: 'Schedule', onPress: schedule }}>
      {pending ? (
        <View style={styles.pending}>
          <View style={styles.pendingText}>
            <Text style={[styles.pendingTitle, { color: colors.text }]}>{pending.title}</Text>
            <Text style={[styles.pendingDate, { color: pending.isOverdue ? colors.danger : colors.textSecondary }]}>
              {`Due ${describeServiceWhen(pending.dueDate, dueTime)}`}
              {asset.maintenanceIntervalDays ? `  ·  every ${asset.maintenanceIntervalDays} days` : ''}
            </Text>
          </View>
          <DueChip nextServiceDate={pending.dueDate} />
        </View>
      ) : dueDate ? (
        <InfoRow label="Next service" value={describeServiceWhen(dueDate, dueTime)} />
      ) : (
        <InfoRow label="Next service" value="None scheduled" />
      )}
      {canEdit ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Log service, calibration, inspection or repair" hitSlop={LINK_HIT_SLOP} onPress={() => setLogging(true)}>
          <Text style={[styles.log, { color: colors.accent }]}>LOG WORK</Text>
        </Pressable>
      ) : null}
      {logging && canEdit ? <LogServiceSheet asset={asset} visible onClose={() => setLogging(false)} /> : null}
      {asset.serviceNotes ? (
        <Pressable accessibilityRole="button" accessibilityLabel={canEdit ? 'Notes. Opens Edit.' : 'Notes'} disabled={!canEdit} onPress={editNotes}>
          <InfoRow label="Notes" value={asset.serviceNotes} />
        </Pressable>
      ) : null}
      {history.map((record) => {
        const doneOn = record.completedDate ?? record.dueDate;
        const files = attachmentsForWork(documents, record.title, doneOn);
        const value = describeCompleted(record, asset.currency);
        if (files.length === 0) return <InfoRow key={record.id} label={formatShortDate(doneOn)} value={value} />;
        return (
          <Pressable
            key={record.id}
            accessibilityRole="button"
            accessibilityLabel={`${record.title}, ${formatShortDate(doneOn)}. ${files.length} ${files.length === 1 ? 'file' : 'files'} attached. Opens the ${files.length === 1 ? 'file' : 'first file'}.`}
            onPress={() => openDocument(files[0])}>
            <InfoRow label={formatShortDate(doneOn)} value={`${value} · ${files.length} ${files.length === 1 ? 'file' : 'files'}`} />
          </Pressable>
        );
      })}
    </Section>
  );
}

const styles = StyleSheet.create({
  pending: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pendingText: { flex: 1, gap: 2 },
  pendingTitle: { fontSize: 15, fontWeight: '500' },
  pendingDate: { fontSize: 13 },
  log: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, paddingTop: 4 },
});
