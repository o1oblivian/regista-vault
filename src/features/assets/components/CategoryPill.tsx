import { Pressable, StyleSheet, Text } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface CategoryPillProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
  /** Shares the row equally with the pills beside it. */
  fill?: boolean;
  /** A bordered cell in an even grid, rather than a floating underlined word. */
  tile?: boolean;
}

/** One filter. Tracked uppercase text, the chosen accent with a short underline when selected. */
export function CategoryPill({ label, isSelected, onPress, fill = false, tile = false }: CategoryPillProps) {
  const colors = useTheme();
  const ripple = useRipple();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      android_ripple={ripple}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={[
        styles.pill,
        fill && styles.fill,
        tile && styles.tile,
        tile
          ? {
              borderColor: isSelected ? colors.accent : colors.border,
              backgroundColor: isSelected ? colors.backgroundSelected : 'transparent',
            }
          : { borderBottomColor: isSelected ? colors.accent : 'transparent' },
      ]}>
      {({ pressed }) => (
        <Text
          numberOfLines={tile ? 2 : 1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[
            styles.label,
            tile && styles.tileLabel,
            { color: isSelected || pressed ? colors.accent : tile ? colors.textSecondary : colors.textMuted },
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: Control.chip,
    maxWidth: '100%',
    paddingHorizontal: Control.padX,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
  },
  fill: { flex: 1, minWidth: 0, paddingHorizontal: Spacing.two },
  tile: {
    width: '100%',
    minWidth: 0,
    height: Control.chip,
    borderWidth: 1,
    borderBottomWidth: 1,
    paddingHorizontal: Spacing.two,
  },
  label: {
    fontFamily: LABEL_FONT,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  tileLabel: { letterSpacing: 0.6, lineHeight: 14, textAlign: 'center', width: '100%' },
});
