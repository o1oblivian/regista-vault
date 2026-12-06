import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/core/theme';

interface CategoryMenuButtonProps {
  onPress: () => void;
  /** A category is selected: the button wears a small mark in the chosen accent. */
  isFiltering: boolean;
}

/** The burger in the search row. It opens the category sheet. */
export function CategoryMenuButton({ onPress, isFiltering }: CategoryMenuButtonProps) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isFiltering ? 'Categories, a filter is on' : 'Categories'}
      onPress={onPress}
      style={[styles.button, { borderColor: colors.border }]}>
      <SymbolView name={{ ios: 'line.3.horizontal', android: 'menu' }} tintColor={colors.text} size={22} />
      {isFiltering ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 52, height: 52, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 8, right: 8, width: 7, height: 7 },
});
