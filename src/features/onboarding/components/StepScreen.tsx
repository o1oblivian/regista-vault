import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RedRule } from '@/components/RedRule';
import { ThemedView } from '@/components/ThemedView';
import { Control, Spacing, Typography, useTheme } from '@/core/theme';

interface StepScreenProps {
  /** Which step this is, counting from 1. */
  step: number;
  /** How many steps the setup has for this account. With one step, the step count and the progress bar are left out. */
  total: number;
  title: string;
  body: string;
  children: ReactNode;
  /** Buttons pinned under the content. */
  footer: ReactNode;
}

/** The shell shared by the setup screens: brand and step on top, the question, then the buttons. */
export function StepScreen({ step, total, title, body, children, footer }: StepScreenProps) {
  const colors = useTheme();

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.top}>
          <Text style={[styles.brand, { color: colors.textSecondary }]}>REGISTA</Text>
          {total > 1 ? <Text style={[styles.step, { color: colors.textSecondary }]}>{`Step ${step} of ${total}`}</Text> : null}
        </View>
        {total > 1 ? (
          <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {Array.from({ length: total }, (_, index) => (
              <View
                key={index}
                style={[styles.segment, { backgroundColor: index < step ? colors.accent : colors.border }]}
              />
            ))}
          </View>
        ) : null}
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
        </KeyboardAvoidingView>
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
    minHeight: Control.height,
  },
  brand: { ...Typography.micro, letterSpacing: 2.4 },
  step: { ...Typography.micro },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: Spacing.four, paddingTop: Spacing.one },
  segment: { flex: 1, height: 2 },
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.five },
  title: { ...Typography.display, fontSize: 32, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 25 },
  footer: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.two },
});
