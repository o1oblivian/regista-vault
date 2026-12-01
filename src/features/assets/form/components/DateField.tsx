import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Radius, useTheme } from '@/core/theme';
import { formatShortDate, isValidIsoDate, parseIsoDate, toIsoDate, todayIso } from '@/lib/dates';

interface DateFieldProps {
  label: string;
  /** ISO `YYYY-MM-DD`, or an empty string when no date is set. */
  value: string;
  onChange: (isoDate: string) => void;
  error?: string;
  /** Allows clearing the date, for optional fields. */
  clearable?: boolean;
}

/** Native date picker: a compact inline control on iOS, the system dialog on Android. */
export function DateField({ label, value, onChange, error, clearable = false }: DateFieldProps) {
  const colors = useTheme();
  const hasDate = isValidIsoDate(value);
  const pickerDate = parseIsoDate(hasDate ? value : todayIso());

  const handleChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'set' && date) onChange(toIsoDate(date));
  };

  const openAndroidPicker = () =>
    DateTimePickerAndroid.open({ value: pickerDate, mode: 'date', onChange: handleChange });

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View
        style={[
          styles.control,
          { backgroundColor: colors.backgroundElement, borderColor: error ? colors.danger : colors.borderSubtle },
        ]}>
        {Platform.OS === 'ios' && hasDate ? (
          <DateTimePicker value={pickerDate} mode="date" display="compact" onChange={handleChange} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${hasDate ? formatShortDate(value) : 'not set'}`}
            onPress={Platform.OS === 'android' ? openAndroidPicker : () => onChange(todayIso())}
            style={styles.valueButton}>
            <Text style={[styles.value, { color: hasDate ? colors.text : colors.textMuted }]}>
              {hasDate ? formatShortDate(value) : 'Set date'}
            </Text>
          </Pressable>
        )}
        {clearable && hasDate ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} onPress={() => onChange('')}>
            <Text style={[styles.clear, { color: colors.accent }]}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{error}</Text> : null}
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
