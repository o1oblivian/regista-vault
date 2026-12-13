import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, useTheme } from '@/core/theme';
import { formatTimeLabel, parseTime, toTime } from '@/domain/reminders/reminderSchedule';
import { haptics } from '@/lib/haptics';

const MINUTE_STEP = 5;

interface TimeFieldProps {
  /** `HH:mm`, 24 hour. */
  value: string;
  onChange: (next: string) => void;
  /** Names the field for screen readers, such as "Default reminder time". */
  label: string;
}

function Step({ label, onPress, glyph }: { label: string; onPress: () => void; glyph: string }) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={({ pressed }) => [styles.step, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[styles.glyph, { color: colors.text }]}>{glyph}</Text>
    </Pressable>
  );
}

/**
 * A time of day without a native picker: hour, minute (in fives) and AM or PM, each with its own steppers.
 * It works the same in Expo Go and on the web, and needs nothing installed.
 */
export function TimeField({ value, onChange, label }: TimeFieldProps) {
  const colors = useTheme();
  const { hour, minute } = parseTime(value);
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const isPm = hour >= 12;

  return (
    <View accessibilityLabel={`${label}, ${formatTimeLabel(value)}`} style={styles.root}>
      <View style={styles.unit}>
        <Step label={`${label}: later hour`} glyph="+" onPress={() => onChange(toTime(hour + 1, minute))} />
        <Text style={[styles.value, { color: colors.text }]}>{String(hour12).padStart(2, '0')}</Text>
        <Step label={`${label}: earlier hour`} glyph="−" onPress={() => onChange(toTime(hour - 1, minute))} />
      </View>
      <Text style={[styles.colon, { color: colors.textSecondary }]}>:</Text>
      <View style={styles.unit}>
        <Step label={`${label}: later minute`} glyph="+" onPress={() => onChange(toTime(hour, minute + MINUTE_STEP))} />
        <Text style={[styles.value, { color: colors.text }]}>{String(minute).padStart(2, '0')}</Text>
        <Step label={`${label}: earlier minute`} glyph="−" onPress={() => onChange(toTime(hour, minute - MINUTE_STEP))} />
      </View>
      <View style={[styles.meridiem, { borderColor: colors.border }]}>
        {(['AM', 'PM'] as const).map((half) => {
          const selected = (half === 'PM') === isPm;
          return (
            <Pressable
              key={half}
              accessibilityRole="radio"
              accessibilityLabel={`${label}: ${half}`}
              accessibilityState={{ selected }}
              onPress={() => {
                if (selected) return;
                haptics.select();
                onChange(toTime(hour + 12, minute));
              }}
              style={[styles.half, selected && { backgroundColor: colors.inverse }]}>
              <Text style={[styles.halfLabel, { color: selected ? colors.onInverse : colors.textSecondary }]}>{half}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.one },
  unit: { alignItems: 'center', gap: Spacing.one },
  step: { width: 40, height: 32, borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 18, lineHeight: 22 },
  value: { fontSize: 24, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 40, textAlign: 'center' },
  colon: { fontSize: 24, fontWeight: '600' },
  meridiem: { marginLeft: Spacing.two, borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  half: { paddingHorizontal: 14, paddingVertical: 10 },
  halfLabel: { fontSize: 13, fontWeight: '600' },
});
