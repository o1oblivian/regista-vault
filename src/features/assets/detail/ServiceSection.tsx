import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { useTheme } from '@/core/theme';
import { useAssetMaintenance } from '@/db/hooks';
import { formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Asset, MaintenanceRecord } from '@/types/asset';

import { DueChip } from '../components/DueChip';
import { Section } from './Section';

const NO_RECORDS: MaintenanceRecord[] = [];

function describeCompleted(record: MaintenanceRecord, currency: string): string {
  return record.cost === undefined ? record.title : `${record.title} · ${formatMoney(record.cost, currency, true)}`;
}

/** The next service with a one-tap completion, then any notes and history. One quiet line when nothing is planned. */
export function ServiceSection({ asset }: { asset: Asset }) {
  const colors = useTheme();
  const { data } = useAssetMaintenance(asset.id);
  const records = data ?? NO_RECORDS;
  const pending = records.find((record) => !record.completedDate);
  const history = records.filter((record) => record.completedDate);

  const markDone = () =>
    pending && router.push({ pathname: '/maintenance/complete/[id]', params: { id: pending.id } });
  const schedule = () => router.push({ pathname: '/asset/edit/[id]', params: { id: asset.id } });

  return (
    <Section
      title="Service"
      action={pending ? { label: 'Mark done', onPress: markDone } : { label: 'Schedule', onPress: schedule }}>
      {pending ? (
        <View style={styles.pending}>
          <View style={styles.pendingText}>
            <Text style={[styles.pendingTitle, { color: colors.text }]}>{pending.title}</Text>
            <Text style={[styles.pendingDate, { color: pending.isOverdue ? colors.danger : colors.textSecondary }]}>
              {`Due ${formatShortDate(pending.dueDate)}`}
              {asset.maintenanceIntervalDays ? `  ·  every ${asset.maintenanceIntervalDays} days` : ''}
            </Text>
          </View>
          <DueChip nextServiceDate={pending.dueDate} />
        </View>
      ) : (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>Nothing scheduled.</Text>
      )}
      {asset.serviceNotes ? <InfoRow label="Notes" value={asset.serviceNotes} /> : null}
      {history.map((record) => (
        <InfoRow
          key={record.id}
          label={formatShortDate(record.completedDate ?? record.dueDate)}
          value={describeCompleted(record, asset.currency)}
        />
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  pending: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pendingText: { flex: 1, gap: 2 },
  pendingTitle: { fontSize: 15, fontWeight: '500' },
  pendingDate: { fontSize: 13 },
  empty: { fontSize: 14 },
});
