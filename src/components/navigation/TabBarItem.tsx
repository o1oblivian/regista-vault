import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { LABEL_FONT, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

import { TAB_BAR_HEIGHT } from './tabBarMetrics';

interface TabBarItemProps {
  label: string;
  accessibilityLabel: string;
  isFocused: boolean;
  renderIcon: (color: ColorValue) => ReactNode;
  onPress: () => void;
  onLongPress: () => void;
}

/** One tab: an icon over a tracked capital label. The active tab takes the chosen accent. */
export function TabBarItem({
  label,
  accessibilityLabel,
  isFocused,
  renderIcon,
  onPress,
  onLongPress,
}: TabBarItemProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const tint = isFocused ? colors.accent : colors.textMuted;

  return (
    <Pressable
      accessibilityRole="tab"
      android_ripple={ripple}
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        if (!isFocused) haptics.select();
        onPress();
      }}
      onLongPress={onLongPress}
      style={styles.item}>
      <View style={[styles.indicator, { backgroundColor: isFocused ? colors.accent : 'transparent' }]} />
      {renderIcon(tint)}
      <Text style={[styles.label, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: {
    flex: 1,
    height: TAB_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  indicator: { position: 'absolute', top: 0, left: 14, right: 14, height: 2 },
  // 10px is the iOS tab-label size. The tracking is trimmed so "MAINTENANCE" fits a fifth of the screen, with a
  // small shrink to spare on a narrow phone.
  label: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 0.3, textTransform: 'uppercase' },
});
