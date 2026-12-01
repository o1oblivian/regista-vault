import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';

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

/** One tab: an icon over a tracked capital label. The active tab is full-strength with a black bar above it. */
export function TabBarItem({
  label,
  accessibilityLabel,
  isFocused,
  renderIcon,
  onPress,
  onLongPress,
}: TabBarItemProps) {
  const colors = useTheme();
  const tint = isFocused ? colors.text : colors.textMuted;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        if (!isFocused) haptics.select();
        onPress();
      }}
      onLongPress={onLongPress}
      style={styles.item}>
      <View style={[styles.indicator, { backgroundColor: isFocused ? colors.text : 'transparent' }]} />
      {renderIcon(tint)}
      <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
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
  label: { fontFamily: LABEL_FONT, fontSize: 9, letterSpacing: 1.1, textTransform: 'uppercase' },
});
