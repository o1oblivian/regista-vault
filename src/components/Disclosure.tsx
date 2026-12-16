import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Control, HEADING_FONT, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface DisclosureProps {
  title: string;
  /** What is inside, shown while closed, so a closed section still tells you its state. */
  summary: string;
  /** Opens the section regardless of a tap, for example when a field inside has an error. */
  forceOpen?: boolean;
  /** Starts open, for a step the person should see before they save. */
  defaultOpen?: boolean;
  children: ReactNode;
}

/** A form section that starts closed: a title and a one-line summary, and a tap to reveal the fields. */
export function Disclosure({ title, summary, forceOpen = false, defaultOpen = false, children }: DisclosureProps) {
  const colors = useTheme();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const expanded = isOpen || forceOpen;

  return (
    <View style={[styles.container, { borderBottomColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${title}. ${summary}`}
        onPress={() => {
          haptics.tap();
          setIsOpen(!expanded);
        }}
        style={({ pressed }) => [styles.header, { opacity: pressed ? 0.6 : 1 }]}>
        <View style={styles.titles}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          {expanded ? null : (
            <Text style={[styles.summary, { color: colors.textMuted }]} numberOfLines={1}>
              {summary}
            </Text>
          )}
        </View>
        <SymbolView
          name={expanded ? { ios: 'chevron.up', android: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more' }}
          tintColor={colors.textSecondary}
          size={18}
        />
      </Pressable>
      {expanded ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderBottomWidth: StyleSheet.hairlineWidth },
  header: { flexDirection: 'row', alignItems: 'center', gap: Control.pad, minHeight: Control.height, paddingVertical: Control.gap },
  titles: { flex: 1, gap: 2 },
  title: { fontFamily: HEADING_FONT, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase' },
  summary: { fontSize: 12 },
  body: { gap: Control.pad, paddingBottom: Control.pad },
});
