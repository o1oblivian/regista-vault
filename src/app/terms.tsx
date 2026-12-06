import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { TERMS_SECTIONS } from '@/features/legal/termsCopy';

/** The terms of use, including that a resale figure is an estimate and not a guaranteed price. */
export default function TermsScreen() {
  const colors = useTheme();

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.lede, { color: colors.textSecondary }]}>Estimated resale values are not a guaranteed sale price.</Text>
        {TERMS_SECTIONS.map((section) => (
          <View key={section.title} style={styles.block}>
            <Text style={[styles.heading, { color: colors.textSecondary }]}>{section.title}</Text>
            <Text style={[styles.body, { color: colors.text }]}>{section.body}</Text>
          </View>
        ))}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.five },
  lede: { fontSize: 18, lineHeight: 26 },
  block: { gap: Spacing.one },
  heading: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  body: { fontSize: 16, lineHeight: 23 },
});
