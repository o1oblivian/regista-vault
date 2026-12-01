import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HEADING_FONT, useTheme } from '@/core/theme';

import { Card } from './Card';

interface SectionCardProps {
  title: string;
  children: ReactNode;
  /** Optional control shown opposite the title, such as a small text button. */
  action?: ReactNode;
}

/** A titled block that groups related content on forms and detail screens: a heading, the content, one hairline. */
export function SectionCard({ title, children, action }: SectionCardProps) {
  const colors = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {title}
        </Text>
        {action}
      </View>
      <Card style={styles.card}>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  title: { fontFamily: HEADING_FONT, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase' },
  card: { paddingTop: 2, paddingBottom: 22, paddingHorizontal: 2, gap: 14 },
});
