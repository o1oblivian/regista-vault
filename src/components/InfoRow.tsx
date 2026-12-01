import { StyleSheet, Text, View } from 'react-native';

import { Typography, useTheme } from '@/core/theme';

interface InfoRowProps {
  label: string;
  value: string;
  valueColor?: string;
}

/** Label on the left, value on the right. Used for read-only detail lists. */
export function InfoRow({ label, value, valueColor }: InfoRowProps) {
  const colors = useTheme();

  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.value, Typography.tabular, { color: valueColor ?? colors.text }]} selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  label: { fontSize: 13 },
  value: { flex: 1, fontSize: 14, fontWeight: '500', textAlign: 'right' },
});
