import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface ActionRowProps {
  icon: SymbolViewProps['name'];
  title: string;
  hint: string;
  onPress: () => void;
}

/** A plain way forward that does not depend on the search: a square icon, a title and a line of explanation. */
export function ActionRow({ icon, title, hint, onPress }: ActionRowProps) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.row, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.icon, { backgroundColor: colors.backgroundSelected }]}>
        <SymbolView name={icon} tintColor={colors.text} size={20} />
      </View>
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
    padding: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  hint: { fontSize: 12, lineHeight: 17 },
});
