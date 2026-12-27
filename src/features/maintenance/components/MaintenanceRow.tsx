import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { Card } from '@/components/Card';
import { useRipple } from '@/components/useRipple';
import { Control, Radius, Typography, useTheme } from '@/core/theme';
import { describeServiceWhen } from '@/domain/reminders/reminderSchedule';
import { placeLabel } from '@/features/assets/form/locationPlaces';
import { formatShortDate } from '@/lib/dates';
import type { MaintenanceItem } from '@/types/asset';

import { repeatLabel, serviceLabel } from '../logic/serviceLabel';

interface MaintenanceRowProps {
  item: MaintenanceItem;
  onOpen: (item: MaintenanceItem) => void;
  onDone?: (item: MaintenanceItem) => void;
}

/** One task: its name first, then the item and where it is, then when it is due. Done stays on the row. */
function MaintenanceRowComponent({ item, onOpen, onDone }: MaintenanceRowProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const ripple = useRipple();
  const pending = !item.completedDate;
  const title = serviceLabel(item.title);
  const place = item.assetLocation ? placeLabel(item.assetLocation, item.assetRecordClass === 'work') : '';
  const where = place ? `${item.assetName} · ${place}` : item.assetName;
  const when = item.completedDate
    ? t('maintenance.doneDate', { date: formatShortDate(item.completedDate) })
    : (() => {
        const due = t('maintenance.dueDate', { when: describeServiceWhen(item.dueDate, item.dueTime) });
        const every = repeatLabel(item.intervalDays);
        return every ? `${due} · ${every}` : due;
      })();

  return (
    <Card style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${where}`}
        android_ripple={ripple}
        onPress={() => onOpen(item)}
        style={styles.main}>
        <AssetPhoto uri={item.assetPhotoUrl} style={styles.photo} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
            {where}
          </Text>
          <Text style={[styles.when, { color: item.isOverdue ? colors.danger : colors.textSecondary }]} numberOfLines={2}>
            {when}
          </Text>
        </View>
      </Pressable>
      {pending && onDone ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('maintenance.markDoneA11y', { title, asset: item.assetName })}
          android_ripple={ripple}
          onPress={() => onDone(item)}
          style={[
            styles.done,
            item.isOverdue
              ? { backgroundColor: colors.accent, borderColor: colors.accent }
              : { borderColor: colors.border },
          ]}>
          <Text style={[styles.doneLabel, { color: item.isOverdue ? colors.onBrand : colors.text }]}>{t('maintenance.done')}</Text>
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
    gap: Control.gap,
    paddingVertical: Control.pad,
    paddingHorizontal: Control.pad,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Control.gap },
  photo: { width: Control.chip, height: Control.chip, borderRadius: Radius.chip },
  text: { flex: 1, gap: 2 },
  title: { ...Typography.heading, fontSize: 15 },
  meta: { fontSize: 13, lineHeight: 18 },
  when: { ...Typography.tabular, fontSize: 13, lineHeight: 18 },
  done: {
    height: Control.chip,
    justifyContent: 'center',
    paddingHorizontal: Control.pad,
    borderRadius: Radius.chip,
    borderWidth: 1,
  },
  doneLabel: { fontSize: 13, fontWeight: '600' },
});
