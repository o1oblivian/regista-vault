import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RedRule } from '@/components/RedRule';
import { ThemedView } from '@/components/themed-view';
import { Spacing, Typography, useTheme } from '@/core/theme';

interface StepScreenProps {
  /** "Step 2 of 3". */
  step: string;
  title: string;
  body: string;
  children: ReactNode;
  /** Buttons pinned under the content. */
  footer: ReactNode;
}

/** The shell shared by the setup screens: brand and step on top, the question, then the buttons. */
export function StepScreen({ step, title, body, children, footer }: StepScreenProps) {
  const colors = useTheme();

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.top}>
          <Text style={[styles.brand, { color: colors.textSecondary }]}>REGISTA</Text>
          <Text style={[styles.step, { color: colors.textSecondary }]}>{step}</Text>
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          <RedRule />
          <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text>
          {children}
        </ScrollView>
        <View style={styles.footer}>{footer}</View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    minHeight: 44,
  },
  brand: { ...Typography.micro, letterSpacing: 2.4 },
  step: { ...Typography.micro },
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.five },
  title: { ...Typography.display, fontSize: 32, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 25 },
  footer: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.two },
});
