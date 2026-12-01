import { StyleSheet, Text, View } from 'react-native';

import { HEADING_FONT, LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Small label above the title, for a section name or a date. */
  eyebrow?: string;
}

/**
 * Tab screen header in the Swiss manner: a heavy rule across the top, a tracked label led by a red square,
 * a large flush-left title set tight, and a quiet subtitle in tabular figures.
 */
export function ScreenHeader({ title, subtitle, eyebrow }: ScreenHeaderProps) {
  const colors = useTheme();

  return (
    <View style={styles.block} accessibilityRole="header">
      <View style={[styles.rule, { backgroundColor: colors.text }]} />
      {eyebrow ? (
        <View style={styles.eyebrowRow}>
          <View style={[styles.square, { backgroundColor: colors.brand }]} />
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{eyebrow}</Text>
        </View>
      ) : null}
      <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={[styles.subtitle, Typography.tabular, { color: colors.textSecondary }]} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8, paddingHorizontal: Spacing.three },
  rule: { height: 4, marginBottom: Spacing.two },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  square: { width: 8, height: 8 },
  eyebrow: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 2, textTransform: 'uppercase' },
  title: { fontFamily: HEADING_FONT, fontSize: 38, lineHeight: 42, letterSpacing: -1 },
  subtitle: { fontSize: 15, lineHeight: 21 },
});