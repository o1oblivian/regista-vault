import { StyleSheet, Text, View } from 'react-native';

import { Spacing, Typography, useTheme } from '@/core/theme';

import { NoirPanel } from './NoirPanel';
import { RedRule } from './RedRule';

export interface Stat {
  label: string;
  value: string;
  /** Overrides the value color, for example danger for something overdue. */
  color?: string;
}

interface StatPanelProps {
  /** The one thing to know. */
  headline: string;
  headlineColor?: string;
  /** One quiet sentence under the headline. */
  caption?: string;
  /** Up to four figures, shown in a row separated by hairlines. */
  stats: readonly Stat[];
}

/**
 * The black hero panel shared by Maintenance, Vault and Settings: a headline, a line of context and a strip
 * of figures. Same shape as the home hero so every tab reads as one app.
 */
export function StatPanel({ headline, headlineColor, caption, stats }: StatPanelProps) {
  return (
    <NoirPanel>
      <PanelBody headline={headline} headlineColor={headlineColor} caption={caption} stats={stats} />
    </NoirPanel>
  );
}

function PanelBody({ headline, headlineColor, caption, stats }: StatPanelProps) {
  const colors = useTheme();

  return (
    <>
      <View style={styles.top}>
        <Text style={[styles.headline, { color: headlineColor ?? colors.text }]} numberOfLines={3}>
          {headline}
        </Text>
        <RedRule style={styles.rule} />
        {caption ? <Text style={[styles.caption, { color: colors.textSecondary }]}>{caption}</Text> : null}
      </View>

      {stats.length > 0 ? (
        <View style={[styles.strip, { borderTopColor: colors.border }]}>
          {stats.map((stat, index) => (
            <View
              key={stat.label}
              accessible
              accessibilityLabel={`${stat.label}: ${stat.value}`}
              style={[styles.stat, index > 0 && { borderLeftColor: colors.border, borderLeftWidth: 1 }]}>
              <Text
                style={[styles.value, { color: stat.color ?? colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}>
                {stat.value}
              </Text>
              <Text style={[styles.label, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: Spacing.three, paddingTop: Spacing.four, paddingBottom: Spacing.four - 4, gap: 6 },
  headline: { ...Typography.display, fontSize: 20, lineHeight: 28 },
  rule: { marginVertical: Spacing.one },
  caption: { fontSize: 15, lineHeight: 22 },
  strip: { flexDirection: 'row', borderTopWidth: 1 },
  stat: { flex: 1, minWidth: 0, paddingVertical: 18, paddingHorizontal: 16, gap: 4 },
  value: { ...Typography.heading, fontSize: 20, ...Typography.tabular },
  label: { ...Typography.micro, fontSize: 11, letterSpacing: 0.9 },
});
