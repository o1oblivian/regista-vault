import { Pressable, StyleSheet, Text } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface CategoryPillProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

/** One filter. No chip: tracked uppercase text, black with a short black underline when selected, grey otherwise. */
export function CategoryPill({ label, isSelected, onPress }: CategoryPillProps) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={[styles.pill, { borderBottomColor: isSelected ? colors.text : 'transparent' }]}>
      {({ pressed }) => (
        <Text
          style={[
            styles.label,
            { color: isSelected || pressed ? colors.text : colors.textMuted },
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingVertical: 10,
    borderBottomWidth: 2,
  },
  label: {
    fontFamily: LABEL_FONT,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
});
