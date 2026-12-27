import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Typography, useTheme } from '@/core/theme';

interface InfoRowProps {
  label: string;
  value: string;
  valueColor?: string;
  /** A small badge or icon shown just before the value, such as a shop monogram. */
  leading?: ReactNode;
}

/** Label on the left, value on the right. Used for read-only detail lists. */
export function InfoRow({ label, value, valueColor, leading }: InfoRowProps) {
  const colors = useTheme();

  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.valueRow}>
        {leading}
        <Text style={[styles.value, Typography.tabular, { color: valueColor ?? colors.text }]} selectable>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  label: { fontSize: 13 },
  valueRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  value: { flexShrink: 1, fontSize: 14, fontWeight: '500', textAlign: 'right' },
});
