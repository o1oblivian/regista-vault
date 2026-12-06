import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Radius, useTheme } from '@/core/theme';
import { formatShortDate, isValidIsoDate } from '@/lib/dates';

import { DateCalendar } from './DateCalendar';

interface DateFieldProps {
  label: string;
  /** ISO `YYYY-MM-DD`, or an empty string when no date is set. */
  value: string;
  onChange: (isoDate: string) => void;
  error?: string;
  /** Allows clearing the date, for optional fields. */
  clearable?: boolean;
}

/** Opens the in-app calendar. The day you tap is the day that is saved. */
export function DateField({ label, value, onChange, error, clearable = false }: DateFieldProps) {
  const colors = useTheme();
  const hasDate = isValidIsoDate(value);
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View
        style={[
          styles.control,
          { backgroundColor: colors.backgroundElement, borderColor: error ? colors.danger : colors.borderSubtle },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${hasDate ? formatShortDate(value) : 'not set'}`}
          onPress={() => setOpen(true)}
          style={styles.valueButton}>
          <Text style={[styles.value, { color: hasDate ? colors.text : colors.textMuted }]}>
            {hasDate ? formatShortDate(value) : 'Set date'}
          </Text>
        </Pressable>
        {clearable && hasDate ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} onPress={() => onChange('')}>
            <Text style={[styles.clear, { color: colors.accent }]}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{error}</Text> : null}
      <DateCalendar
        visible={open}
        label={label}
        value={hasDate ? value : ''}
        onClose={() => setOpen(false)}
        onSelect={(iso) => {
          onChange(iso);
          setOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
  control: {
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.card - 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  valueButton: { flex: 1, minHeight: 48, justifyContent: 'center' },
  value: { fontSize: 15 },
  clear: { fontSize: 13, fontWeight: '600' },
  error: { fontSize: 12 },
});
