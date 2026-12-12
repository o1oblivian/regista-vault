import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { Card } from '@/components/Card';
import { useRipple } from '@/components/useRipple';
import { Radius, Typography, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { DueChip } from '@/features/assets/components/DueChip';
import { formatShortDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { MaintenanceItem } from '@/types/asset';

interface MaintenanceRowProps {
  item: MaintenanceItem;
  onOpenAsset: (item: MaintenanceItem) => void;
  onComplete: (item: MaintenanceItem) => void;
  /** Opens this service's own reminder days and times. */
  onEditReminders?: (item: MaintenanceItem) => void;
}

function describe(item: MaintenanceItem, currency: string): string {
  if (item.completedDate) {
    const cost = item.cost === undefined ? '' : ` · ${formatMoney(item.cost, currency, true)}`;
    return `Done ${formatShortDate(item.completedDate)}${cost}`;
  }
  return `Due ${formatShortDate(item.dueDate)}`;
}

/** One service: the item it belongs to, what is due and when, with a one-tap completion. */
function MaintenanceRowComponent({ item, onOpenAsset, onComplete, onEditReminders }: MaintenanceRowProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const currency = useActiveCurrency();
  const isPending = !item.completedDate;

  return (
    <Card style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.assetName}, ${item.title}`}
        android_ripple={ripple}
        onPress={() => onOpenAsset(item)}
        style={styles.main}>
        <AssetPhoto uri={item.assetPhotoUrl} style={styles.photo} />
        <View style={styles.text}>
          <Text style={[styles.asset, { color: colors.text }]} numberOfLines={1}>
            {item.assetName}
          </Text>
          <Text style={[styles.detail, { color: item.isOverdue ? colors.danger : colors.textSecondary }]}>
            {item.title} · {describe(item, currency)}
          </Text>
          {isPending ? <DueChip nextServiceDate={item.dueDate} /> : null}
        </View>
      </Pressable>
      {isPending && onEditReminders ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Reminder times for ${item.title} on ${item.assetName}`}
          hitSlop={8}
          android_ripple={ripple}
          onPress={() => onEditReminders(item)}
          style={[styles.bell, { borderColor: colors.border }]}>
          <SymbolView name={{ ios: 'bell', android: 'notifications' }} tintColor={colors.textSecondary} size={16} />
        </Pressable>
      ) : null}
      {isPending ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mark ${item.title} for ${item.assetName} done`}
          android_ripple={ripple}
          onPress={() => onComplete(item)}
          style={[
            styles.done,
            item.isOverdue
              ? { backgroundColor: colors.accent, borderColor: colors.accent }
              : { borderColor: colors.border },
          ]}>
          <Text style={[styles.doneLabel, { color: item.isOverdue ? colors.onBrand : colors.text }]}>Done</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

export const MaintenanceRow = memo(MaintenanceRowComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 56, height: 56, borderRadius: Radius.chip },
  text: { flex: 1, gap: 4 },
  asset: { ...Typography.heading, fontSize: 15 },
  detail: { ...Typography.tabular, fontSize: 13 },
  bell: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  done: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  doneLabel: { fontSize: 13, fontWeight: '600' },
});
