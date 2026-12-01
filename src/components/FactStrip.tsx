import { StyleSheet, Text, View } from 'react-native';

import { SERIF_FONT, Spacing, useTheme } from '@/core/theme';

export interface Fact {
  label: string;
  value: string;
  /** A short line under the value, such as "3 of 4 entered". */
  note?: string;
}

/** A row of figures between two hairlines: a tracked label over a serif value. Used for the summaries at the top of a view. */
export function FactStrip({ facts }: { facts: readonly Fact[] }) {
  const colors = useTheme();

  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      {facts.map((fact) => (
        <View key={fact.label} style={styles.fact}>
          <Text style={[styles.label, { color: colors.textMuted }]} numberOfLines={2}>
            {fact.label}
          </Text>
          <Text style={[styles.value, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
            {fact.value}
          </Text>
          {fact.note ? (
            <Text style={[styles.note, { color: colors.textSecondary }]} numberOfLines={2}>
              {fact.note}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.three },
  fact: { flex: 1, gap: 4 },
  label: { fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase' },
  value: { fontFamily: SERIF_FONT, fontSize: 20 },
  note: { fontSize: 11, lineHeight: 15 },
});
