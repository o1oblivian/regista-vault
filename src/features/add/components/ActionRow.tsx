import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface ActionRowProps {
  icon: SymbolViewProps['name'];
  title: string;
  hint: string;
  onPress: () => void;
}

/** A hairline row for a way forward that does not depend on the search. */
export function ActionRow({ icon, title, hint, onPress }: ActionRowProps) {
  const colors = useTheme();
  const ripple = useRipple();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      android_ripple={ripple}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <SymbolView name={icon} tintColor={colors.text} size={18} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 16, lineHeight: 21 },
  hint: { fontSize: 12, lineHeight: 17 },
});
