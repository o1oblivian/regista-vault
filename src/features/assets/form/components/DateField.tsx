import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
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
  /**
   * Lets the screen open the calendar itself, for a choice that needs a date the moment it is picked. Without these
   * the field opens and closes its own calendar when tapped.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Days before this one cannot be picked. For a date that has to be today or later. */
  minDate?: string;
}

/** Opens the in-app calendar. The day you tap is the day that is saved. */
export function DateField({ label, value, onChange, error, clearable = false, open: openProp, onOpenChange, minDate }: DateFieldProps) {
  const colors = useTheme();
  const hasDate = isValidIsoDate(value);
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View style={[styles.control, { borderBottomColor: error ? colors.danger : colors.border }]}>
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
        minDate={minDate}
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
  container: { gap: Spacing.two },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  control: {
    minHeight: Control.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  valueButton: { flex: 1, minHeight: Control.height, justifyContent: 'center' },
  value: { fontSize: 16 },
  clear: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  error: { fontSize: 12 },
});
