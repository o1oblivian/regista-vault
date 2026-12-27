import { Pressable, StyleSheet, Text } from 'react-native';

import { Spacing, useTheme } from '@/core/theme';

interface HeaderTextButtonProps {
  label: string;
  onPress: () => void;
  /** Colors the label with the destructive tone. */
  destructive?: boolean;
  /** A 14px medium label with extra padding, for headers that pair it with a 16px title. */
  compact?: boolean;
}

/** Plain text action for navigation headers (Cancel, Edit, Done). */
export function HeaderTextButton({ label, onPress, destructive = false, compact = false }: HeaderTextButtonProps) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={10}
      onPress={onPress}
      style={compact ? styles.compactButton : styles.button}>
      <Text
        style={[
          compact ? styles.compactLabel : styles.label,
          { color: destructive ? colors.danger : colors.accent },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: 4, paddingVertical: 4 },
  label: { fontSize: 16, fontWeight: '500' },
  compactButton: { paddingHorizontal: Spacing.two + 2, paddingVertical: Spacing.two },
  compactLabel: { fontSize: 14, fontWeight: '500' },
});
