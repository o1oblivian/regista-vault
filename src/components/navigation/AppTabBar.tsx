import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';

import { Spacing, useTheme } from '@/core/theme';

import { ElevatedIntakeButton } from './ElevatedIntakeButton';
import { TabBarItem } from './TabBarItem';
import { TAB_ICON_SIZE } from './tabBarMetrics';

/**
 * Persistent bottom bar in the banking-app style: a flat, full-width white bar with a hairline on top,
 * four labelled tabs and the add button set into the middle (Assets, Maintenance, [+], Vault, Settings).
 */
export function AppTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const colors = useTheme();
  const addSlot = Math.floor(state.routes.length / 2);

  const items = state.routes.flatMap((route, index) => {
    const isFocused = state.index === index;
    const { options } = descriptors[route.key];
    const label =
      typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);

    const tab = (
      <TabBarItem
        key={route.key}
        label={label}
        accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
        isFocused={isFocused}
        renderIcon={(color) => options.tabBarIcon?.({ focused: isFocused, color, size: TAB_ICON_SIZE })}
        onPress={() => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) navigateToTab(route.key);
        }}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
      />
    );

    return index === addSlot
      ? [<ElevatedIntakeButton key="intake" onPress={() => router.push('/add')} />, tab]
      : [tab];
  });

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.backgroundElement,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, Spacing.two),
        },
      ]}>
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
