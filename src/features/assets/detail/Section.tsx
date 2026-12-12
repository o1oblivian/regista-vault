import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';

interface SectionProps {
  title: string;
  /** One quiet text action opposite the title. */
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}

/** A block of the item page: a small tracked label, one optional action, the content, a hairline above. */
export function Section({ title, action, children }: SectionProps) {
  const colors = useTheme();

  return (
    <View style={[styles.section, { borderTopColor: colors.border }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textSecondary }]} accessibilityRole="header">
          {title}
        </Text>
        {action ? (
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={action.onPress}>
            <Text style={[styles.action, { color: colors.text }]}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.three, gap: Spacing.three - 2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  action: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
});
