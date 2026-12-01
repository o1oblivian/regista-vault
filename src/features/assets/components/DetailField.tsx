import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';

interface DetailFieldProps {
  label: string;
  value: string;
  /** Overrides the value color, for example amber for upcoming service. */
  valueColor?: string;
}

/** A muted caption over a value: the building block of the card detail rows. */
export function DetailField({ label, value, valueColor }: DetailFieldProps) {
  const colors = useTheme();

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.value, { color: valueColor ?? colors.text }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
  },
  value: {
    fontSize: 12,
    fontWeight: '500',
  },
});
