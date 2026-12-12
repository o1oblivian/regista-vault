import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface IconToggleProps<Id extends string> {
  options: readonly { id: Id; label: string; symbol: SymbolViewProps['name'] }[];
  value: Id;
  onChange: (id: Id) => void;
}

/** A few icon buttons with the chosen one underlined, in the same quiet style as the list / tiles switch. */
export function IconToggle<Id extends string>({ options, value, onChange }: IconToggleProps<Id>) {
  const colors = useTheme();

  return (
    <View accessibilityRole="radiogroup" style={styles.row}>
      {options.map((option) => {
        const isSelected = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: isSelected }}
            hitSlop={6}
            onPress={() => {
              if (!isSelected) haptics.select();
              onChange(option.id);
            }}
            style={[styles.item, { borderBottomColor: isSelected ? colors.accent : colors.border }]}>
            <SymbolView name={option.symbol} tintColor={isSelected ? colors.accent : colors.textMuted} size={22} />
            <Text style={[styles.label, { color: isSelected ? colors.accent : colors.textMuted }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  item: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: Spacing.two, borderBottomWidth: 2 },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
});
