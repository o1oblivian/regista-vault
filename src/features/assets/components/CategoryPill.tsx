import { Pressable, StyleSheet, Text } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { LABEL_FONT, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface CategoryPillProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

/** One filter. Tracked uppercase text, the chosen accent with a short underline when selected. */
export function CategoryPill({ label, isSelected, onPress }: CategoryPillProps) {
  const colors = useTheme();
  const ripple = useRipple();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      android_ripple={ripple}
      // The pill is about 36px tall; the slop lifts the touch area to 44px.
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={[styles.pill, { borderBottomColor: isSelected ? colors.accent : 'transparent' }]}>
      {({ pressed }) => (
        <Text
          style={[
            styles.label,
            { color: isSelected || pressed ? colors.accent : colors.textMuted },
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
