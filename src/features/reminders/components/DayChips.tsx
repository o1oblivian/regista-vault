import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Control, Radius, Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

/** The days a reminder offers, in one equal row. The same four as the item Reminders sheet. */
export const REMINDER_DAY_CHOICES = [14, 7, 3, 1] as const;

export function dayChipLabel(day: number, translate?: (key: string, options?: Record<string, string | number>) => string): string {
  if (!translate) return day === 1 ? '1 day' : `${day} days`;
  return day === 1
    ? translate('settings.reminderOneDay')
    : translate('settings.reminderManyDays', { count: day });
}

/** The offered days that are on. When none of them are, 7 days stays on so a reminder still has a day. */
export function selectedReminderDays(offsets: readonly number[]): number[] {
  const picked = REMINDER_DAY_CHOICES.filter((day) => offsets.includes(day));
  return picked.length > 0 ? [...picked] : [7];
}

/** One equal-width row of day chips. The last selected day stays on. */
export function DayChips({
  days,
  selected,
  onToggle,
  disabled = false,
}: {
  days: readonly number[];
  selected: readonly number[];
  onToggle: (day: number) => void;
  /** The row cannot be changed yet, for a sheet that is still loading. */
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useTheme();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  return (
    <View style={styles.row}>
      {days.map((day) => {
        const on = selected.includes(day);
        const locked = disabled || (on && selected.length === 1);
        const label = dayChipLabel(day, translate);
        return (
          <Pressable
            key={day}
            accessibilityRole="checkbox"
            accessibilityLabel={label}
            accessibilityState={{ checked: on, disabled: locked }}
            disabled={locked}
            onPress={() => {
              haptics.select();
              onToggle(day);
            }}
            style={[
              styles.chip,
              { borderColor: on ? colors.inverse : colors.border },
              on && { backgroundColor: colors.inverse },
              locked && styles.locked,
            ]}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[styles.label, { color: on ? colors.onInverse : colors.textSecondary }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap },
  chip: {
    flex: 1,
    height: Control.chip,
    paddingHorizontal: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  label: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  locked: { opacity: 0.7 },
});
