import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/ThemedView';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';

export interface LegalSection {
  title: string;
  body?: string;
  /** A short list under the body. */
  points?: readonly string[];
}

/** One layout for every legal page (terms, privacy), so they always look alike. Everything is drawn from local text, so it works offline. */
export function LegalDocument({ lede, sections, footer }: { lede: string; sections: readonly LegalSection[]; footer?: string }) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + insets.bottom }]}>
        <Text style={[styles.lede, { color: colors.textSecondary }]}>{lede}</Text>
        {sections.map((section) => (
          <View key={section.title} style={styles.block}>
            <Text style={[styles.heading, { color: colors.textSecondary }]}>{section.title}</Text>
            {section.body ? <Text style={[styles.body, { color: colors.text }]}>{section.body}</Text> : null}
            {section.points?.map((point) => (
              <View key={point} style={styles.point}>
                <Text style={[styles.bullet, { color: colors.textMuted }]}>•</Text>
                <Text style={[styles.body, styles.pointText, { color: colors.text }]}>{point}</Text>
              </View>
            ))}
          </View>
        ))}
        {footer ? <Text style={[styles.footer, { color: colors.textMuted }]}>{footer}</Text> : null}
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
  point: { flexDirection: 'row', gap: Spacing.two },
  bullet: { fontSize: 16, lineHeight: 23 },
  pointText: { flex: 1 },
  footer: { fontSize: 13, lineHeight: 19 },
});
