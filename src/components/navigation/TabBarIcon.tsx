import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { TAB_ICON_SIZE } from './tabBarMetrics';

interface TabBarIconProps {
  /** `{ ios: SF Symbol, android: Material Symbol }`. */
  name: ComponentProps<typeof SymbolView>['name'];
  color: ColorValue;
}

export function TabBarIcon({ name, color }: TabBarIconProps) {
  return <SymbolView name={name} tintColor={color} size={TAB_ICON_SIZE} />;
}
